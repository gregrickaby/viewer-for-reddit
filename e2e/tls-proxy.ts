/*
 * HTTPS in front of the app for WebKit. WebKit on Linux keeps and sends the app's `__Host-`
 * session cookies only over https, as on the live site. The certificate is made at each start
 * with `openssl` and trusted by nobody, so the tests set `ignoreHTTPSErrors`.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { request } from 'node:http'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import path from 'node:path'

const APP_PORT = Number(process.env.APP_PORT ?? 3100)
const TLS_PORT = Number(process.env.TLS_PORT ?? 3443)

function certificate(): { key: Buffer; cert: Buffer } {
  const dir = mkdtempSync(path.join(tmpdir(), 'e2e-tls-'))
  const key = path.join(dir, 'key.pem')
  const cert = path.join(dir, 'cert.pem')
  try {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '2',
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=DNS:localhost',
        '-keyout',
        key,
        '-out',
        cert,
      ],
      { stdio: 'ignore' },
    )
    return { key: readFileSync(key), cert: readFileSync(cert) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** The app builds its redirects with its own http address, which would leave https. */
const APP_ORIGIN = new RegExp(`^https?://localhost:${APP_PORT}(?=[/?#]|$)`)

const tls = certificate()

/** What a client that checks the certificate, such as the proxy's own test, trusts. */
export const cert = tls.cert

export const server = createServer(tls, (incoming, outgoing) => {
  const upstream = request(
    {
      host: 'localhost',
      port: APP_PORT,
      method: incoming.method,
      path: incoming.url,
      // Host included: the app checks a Server Action's Origin against it.
      headers: incoming.headers,
    },
    (answer) => {
      const { location } = answer.headers
      outgoing.writeHead(answer.statusCode ?? 502, {
        ...answer.headers,
        ...(location && {
          location: location.replace(APP_ORIGIN, `https://localhost:${TLS_PORT}`),
        }),
      })
      answer.pipe(outgoing)
    },
  )
  // The app isn't up yet, which Playwright waits out.
  upstream.on('error', () => outgoing.writeHead(502).end())
  incoming.pipe(upstream)
}).listen(TLS_PORT, () => console.log(`TLS proxy on https://localhost:${TLS_PORT}`))
