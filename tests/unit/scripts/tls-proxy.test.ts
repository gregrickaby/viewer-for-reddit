// @vitest-environment node
import { once } from 'node:events'
import { createServer, type Server } from 'node:http'
import { request } from 'node:https'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import type * as TlsProxy from '@/e2e/tls-proxy'
import config from '@/playwright.config'

// One port for each process, so checks running in two checkouts don't collide.
const PORT = 40_000 + (process.pid % 20_000)

let app: Server
let appPort: number
let proxy: typeof TlsProxy
const received: Array<Record<string, string | undefined>> = []

beforeAll(async () => {
  app = createServer((req, res) => {
    received.push({
      method: req.method,
      url: req.url,
      host: req.headers.host,
      cookie: req.headers.cookie,
    })
    res.writeHead(307, {
      'content-type': 'text/plain',
      location: `http://localhost:${appPort}/home`,
      'set-cookie': ['a=1; Secure', 'b=2; Secure'],
    })
    res.end('from the app')
  })
  await new Promise<void>((resolve) => app.listen(0, resolve))
  appPort = (app.address() as AddressInfo).port
  // The proxy reads its ports when it loads.
  vi.stubEnv('APP_PORT', String(appPort))
  vi.stubEnv('TLS_PORT', String(PORT))
  vi.spyOn(console, 'log').mockImplementation(() => {})
  proxy = await import('@/e2e/tls-proxy')
  if (!proxy.server.listening) await once(proxy.server, 'listening')
}, 30_000)

afterAll(() => {
  proxy.server.close()
  app.close()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('the e2e TLS proxy', () => {
  it('passes a request and its answer through, keeping redirects on https', async () => {
    const answer = await new Promise<{ location?: string; cookies?: string[]; body: string }>(
      (resolve, reject) => {
        request(
          `https://localhost:${PORT}/x?y=1`,
          { method: 'POST', headers: { cookie: 'c=3' }, ca: proxy.cert, servername: 'localhost' },
          (res) => {
            let body = ''
            res.on('data', (chunk) => (body += String(chunk)))
            res.on('end', () =>
              resolve({ location: res.headers.location, cookies: res.headers['set-cookie'], body }),
            )
          },
        )
          .on('error', reject)
          .end()
      },
    )
    expect(answer).toEqual({
      location: `https://localhost:${PORT}/home`,
      cookies: ['a=1; Secure', 'b=2; Secure'],
      body: 'from the app',
    })
    expect(received).toEqual([
      { method: 'POST', url: '/x?y=1', host: `localhost:${PORT}`, cookie: 'c=3' },
    ])
  })

  it('is where WebKit opens the app, since it keeps the session cookies only over https', () => {
    const webkit = config.projects?.find((project) => project.name === 'webkit')
    expect(webkit?.use).toMatchObject({
      baseURL: 'https://localhost:3443',
      ignoreHTTPSErrors: true,
    })
  })
})
