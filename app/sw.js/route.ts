import { connection } from 'next/server'

import {
  buildServiceWorker,
  deploymentId,
  serviceWorkerEnabled,
} from '@/lib/browser/service-worker'

/**
 * The service worker script. `connection()` keeps it out of the prerender, so the off switch
 * and the deployment id are read when the browser asks, not when the app was built. `no-cache`
 * makes the browser check for a new script on each visit.
 */
export async function GET(_request: Request) {
  await connection()
  const script = buildServiceWorker({ id: deploymentId(), enabled: serviceWorkerEnabled() })
  return new Response(script, {
    headers: {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Service-Worker-Allowed': '/',
    },
  })
}
