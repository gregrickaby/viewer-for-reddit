import styles from './settings-skeleton.module.css'

/**
 * The shapes of the page's two sections, a heading over a switch row, then a heading over a
 * legend and three radio rows, with one busy label for assistive technology. Its shapes share
 * the feed skeleton's sweep.
 *
 * @summary the loading placeholder for the Settings page
 */
export function SettingsSkeleton() {
  return (
    <div aria-busy="true">
      <span className="visually-hidden">Loading settings…</span>
      <span aria-hidden="true" className={`skeleton-sweep ${styles.shape} ${styles.title}`} />
      <div aria-hidden="true" className={`${styles.row} ${styles.switch}`}>
        <span className={`skeleton-sweep ${styles.shape} ${styles.label}`} />
        <span className={`skeleton-sweep ${styles.shape} ${styles.track}`} />
      </div>
      <span aria-hidden="true" className={`skeleton-sweep ${styles.shape} ${styles.title}`} />
      <span aria-hidden="true" className={`skeleton-sweep ${styles.shape} ${styles.legend}`} />
      {[0, 1, 2].map((index) => (
        <div aria-hidden="true" className={styles.row} key={index}>
          <span className={`skeleton-sweep ${styles.shape} ${styles.label}`} />
          <span className={`skeleton-sweep ${styles.shape} ${styles.radio}`} />
        </div>
      ))}
    </div>
  )
}
