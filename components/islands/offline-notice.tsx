'use client'

import { useOffline } from 'next/offline'

import { OfflineNotice } from '@/components/design/shell/offline-notice'

import styles from './offline-notice.module.css'

/**
 * Holds the polite live region, always mounted so screen readers hear the notice arrive, and
 * puts the offline bar in it while Next reports a lost connection. It sits in the page's flow,
 * held under the header, so it covers nothing.
 *
 * @summary the offline bar, shown only while offline
 */
export function OfflineStatus() {
  const offline = useOffline()
  return (
    <div aria-live="polite" className={styles.region} data-offline-region>
      {offline ? <OfflineNotice /> : null}
    </div>
  )
}
