import styles from './offline-notice.module.css'

/**
 * A slim bar for a lost connection: "You're offline. Changes and new pages wait until you're
 * back." It only displays; the page decides when to show it and puts it in a live region.
 *
 * @summary the offline bar
 */
export function OfflineNotice() {
  return (
    <p className={styles.root}>
      You&apos;re offline. Changes and new pages wait until you&apos;re back.
    </p>
  )
}
