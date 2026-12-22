import styles from './live-skeleton.module.css'

/**
 * A title bar, the status line and four placeholders shaped like live updates (a line for the
 * time and two of text), with one busy label for assistive technology. A placeholder is about
 * as high as an update with two lines of text. The shapes share the feed skeleton's sweep.
 *
 * @summary the loading placeholder for a live thread
 */
export function LiveSkeleton() {
  return (
    <div aria-busy="true" className={styles.root}>
      <span className="visually-hidden">Loading live thread…</span>
      <span aria-hidden="true" className={`skeleton-sweep ${styles.shape} ${styles.title}`} />
      <span aria-hidden="true" className={`skeleton-sweep ${styles.shape} ${styles.status}`} />
      {[0, 1, 2, 3].map((index) => (
        <div aria-hidden="true" className={styles.row} key={index}>
          <span className={`skeleton-sweep ${styles.shape} ${styles.time}`} />
          <span className={`skeleton-sweep ${styles.shape} ${styles.line}`} />
          <span className={`skeleton-sweep ${styles.shape} ${styles.line} ${styles.short}`} />
        </div>
      ))}
    </div>
  )
}
