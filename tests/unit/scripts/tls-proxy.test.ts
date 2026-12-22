// @vitest-environment node
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer, type Server } from 'node:http'
import { request } from 'node:https'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/playwright.config'

// One port for each process, so checks running in two checkouts don't collide.
const PORT = 40_000 + (process.pid % 20_000)

let app: Server
let appPort: number
let proxy: ChildProcess

beforeAll(async () => {
  app = createServer((req, res) => {
    res.writeHead(307, {
      location: `http://localhost:${appPort}/home`,
      'set-cookie': ['a=1; Secure', 'b=2; Secure'],
    })
    res.end(`${req.method} ${req.url} ${req.headers.host} ${req.headers.cookie}`)
  })
  await new Promise<void>((resolve) => app.listen(0, resolve))
  appPort = (app.address() as AddressInfo).port
  proxy = spawn('node_modules/.bin/tsx', ['e2e/tls-proxy.ts'], {
    env: { ...process.env, APP_PORT: String(appPort), TLS_PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise((resolve, reject) => {
    proxy.stdout?.once('data', resolve)
    proxy.once('exit', () => reject(new Error('The TLS proxy did not start')))
  })
}, 30_000)

afterAll(() => {
  proxy.kill()
  app.close()
})

describe('the e2e TLS proxy', () => {
  it('passes a request and its answer through, keeping redirects on https', async () => {
    const answer = await new Promise<{ location?: string; cookies?: string[]; body: string }>(
      (resolve, reject) => {
        request(
          `https://localhost:${PORT}/x?y=1`,
          { method: 'POST', headers: { cookie: 'c=3' }, rejectUnauthorized: false },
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
      body: `POST /x?y=1 localhost:${PORT} c=3`,
    })
  })

  it('is where WebKit opens the app, since it keeps the session cookies only over https', () => {
    const webkit = config.projects?.find((project) => project.name === 'webkit')
    expect(webkit?.use).toMatchObject({
      baseURL: 'https://localhost:3443',
      ignoreHTTPSErrors: true,
    })
  })
})
