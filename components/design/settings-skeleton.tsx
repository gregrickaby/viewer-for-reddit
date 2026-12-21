import styles from './settings-skeleton.module.css'

/**
 * One heading shape and three row shapes, with one busy label for assistive technology. It is as
 * high as a `SettingsSection` with three switch rows, and its shapes share the feed skeleton's
 * sweep.
 *
 * @summary the loading placeholder for the Settings page
 */
export function SettingsSkeleton() {
  return (
    <div aria-busy="true" className={styles.root}>
      <span className="visually-hidden">Loading settings…</span>
      <span aria-hidden="true" className={`${styles.shape} ${styles.title}`} />
      {[0, 1, 2].map((index) => (
        <div aria-hidden="true" className={styles.row} key={index}>
          <span className={`${styles.shape} ${styles.label}`} />
          <span className={`${styles.shape} ${styles.track}`} />
        </div>
      ))}
    </div>
  )
}
