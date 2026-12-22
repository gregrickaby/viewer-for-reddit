/**
 * The service worker behind install and self-update ([ADR 0005](docs/adr/0005-install-and-self-update.md)).
 * It answers a page load with the offline screen when the network fails, and tells open pages
 * which deployment it came from. It stores nothing: no Cache Storage, no IndexedDB.
 */

/** The `type` of the message a worker posts to pages, with the deployment it carries. */
export const DEPLOYMENT_MESSAGE = 'deployment'

/** The `type` of the message a page posts to ask the worker which deployment it carries. */
export const DEPLOYMENT_QUESTION = 'deployment?'

/** The deployment this server runs: the commit Coolify built, empty when there is none. */
export function deploymentId(): string {
  return process.env.SOURCE_COMMIT || process.env.NEXT_DEPLOYMENT_ID || ''
}

/** Whether the worker is on. Read when asked, so flipping `SERVICE_WORKER` needs no build. */
export function serviceWorkerEnabled(): boolean {
  return process.env.SERVICE_WORKER !== 'off'
}

/*
 * The offline screen is one self-contained page: inline styles, no script, no other file.
 * Its colors and type are the approved values in `app/styles/design-tokens.css` (surface-page,
 * text-1, text-2, primary-fill, primary-contrast, type-state-title, type-body, type-button),
 * written out because the worker can't load a stylesheet. The words are the approved offline
 * screen story's. "Try again" is a link to the address that failed (`href=""` is the page's own
 * address), so it works without JavaScript.
 */
export const OFFLINE_SCREEN = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<title>You're offline</title>
<style>
:root{color-scheme:light dark}
body{margin:0;min-block-size:100dvh;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:2rem 1rem;background:light-dark(#fff,#0e1113);color:light-dark(#181c1f,#eef1f3);font:400 16px/22px -apple-system,system-ui,'Segoe UI',roboto,'Helvetica Neue',arial,sans-serif}
main{max-inline-size:480px;text-align:center}
h1{margin:0;font-weight:700;font-size:24px;line-height:28px;text-wrap:balance}
p{margin:.5rem 0 0;color:light-dark(#5c6c74,#8ba2ad)}
a{display:inline-flex;align-items:center;justify-content:center;block-size:40px;margin-block-start:1rem;padding:0 .75rem;border-radius:999px;background:light-dark(#000,#eef1f3);color:light-dark(#fff,#000);font-weight:600;font-size:14px;line-height:20px;text-decoration:none}
a:focus-visible{outline:2px solid currentcolor;outline-offset:2px}
</style>
</head>
<body>
<main>
<h1>You're offline</h1>
<p>Check your connection, then try again.</p>
<a href="">Try again</a>
</main>
</body>
</html>`

/**
 * The text of `/sw.js`. On: it takes over at once, answers a failed page load with the offline
 * screen and passes everything else (including a server error) to the network untouched, and
 * tells every open page its deployment. Off: it replaces any worker the browser holds, removes
 * itself, and handles nothing.
 */
export function buildServiceWorker({ id, enabled }: { id: string; enabled: boolean }): string {
  if (!enabled) {
    return `self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.registration.unregister()))
`
  }
  return `const ID = ${JSON.stringify(id)}
const OFFLINE = ${JSON.stringify(OFFLINE_SCREEN)}
const tell = (client) => client.postMessage({ type: ${JSON.stringify(DEPLOYMENT_MESSAGE)}, id: ID })

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.registration.navigationPreload ? self.registration.navigationPreload.enable() : null,
      self.clients.matchAll({ includeUncontrolled: true }).then((all) => all.forEach(tell)),
    ]),
  )
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === ${JSON.stringify(DEPLOYMENT_QUESTION)} && event.source) {
    tell(event.source)
  }
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.mode !== 'navigate') return
  event.respondWith(
    (async () => {
      try {
        return (await event.preloadResponse) || (await fetch(request))
      } catch {
        return new Response(OFFLINE, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
        })
      }
    })(),
  )
})
`
}
