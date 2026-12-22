'use client'

import { useOffline } from 'next/offline'
import { useEffect } from 'react'

import { OfflineNotice } from '@/components/design/shell/offline-notice'

import { useCommentWaiting } from './comments-waiting'
import styles from './offline-notice.module.css'

/**
 * Holds the polite live region, always mounted so screen readers hear the notice arrive, and
 * puts the offline bar in it while Next reports a lost connection. It sits in the page's flow,
 * held under the header, so it covers nothing. While a comment waits for the connection, closing
 * or reloading the page asks first.
 *
 * @summary the offline bar, shown only while offline
 */
export function OfflineStatus() {
  const offline = useOffline()
  const atRisk = useCommentWaiting() && offline

  // Listened for only while there is something to lose: a standing listener can keep the page
  // out of the back/forward cache.
  useEffect(() => {
    if (!atRisk) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [atRisk])
  return (
    <div aria-live="polite" className={styles.region} data-offline-region>
      {offline ? <OfflineNotice /> : null}
    </div>
  )
}
