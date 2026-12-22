import { connection } from 'next/server'

import { AppUpdater } from '@/components/islands/app-updater'
import { deploymentId, serviceWorkerEnabled } from '@/lib/browser/service-worker'

/**
 * Mounts the service worker island with this deployment's id and the off switch, both read
 * when the page is requested, so the prerendered shell carries neither.
 */
export async function AppUpdaterGate() {
  await connection()
  return <AppUpdater deploymentId={deploymentId()} enabled={serviceWorkerEnabled()} />
}
