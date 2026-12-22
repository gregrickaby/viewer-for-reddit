import styles from './comment-skeleton.module.css'

/** The shapes of one comment: the header, two lines of text and three action pills. */
function Shapes() {
  return (
    <>
      <span className={styles.header}>
        <span className={`skeleton-sweep ${styles.shape} ${styles.avatar}`} />
        <span className={`skeleton-sweep ${styles.shape} ${styles.byline}`} />
      </span>
      <span className={styles.text}>
        <span className={`skeleton-sweep ${styles.shape} ${styles.textLine}`} />
        <span className={`skeleton-sweep ${styles.shape} ${styles.textLine} ${styles.short}`} />
      </span>
      <span className={styles.actions}>
        <span className={`skeleton-sweep ${styles.shape} ${styles.action} ${styles.wide}`} />
        <span className={`skeleton-sweep ${styles.shape} ${styles.action} ${styles.medium}`} />
        <span className={`skeleton-sweep ${styles.shape} ${styles.action} ${styles.small}`} />
      </span>
    </>
  )
}

/**
 * Placeholders shaped like the comments while they load, with one busy label for assistive
 * technology. Each is a round picture the size of a comment's avatar, a byline, two lines of
 * text and three action pills, 16px apart, and the second has one reply indented under it. When
 * the reader allows motion, one soft band sweeps across all the shapes in step.
 *
 * @summary placeholders for the comments while they load
 */
export function CommentSkeleton({
  count = 3,
}: {
  /** How many comments to stand in for. It defaults to 3. */
  count?: number
}) {
  return (
    <div aria-busy="true" className={styles.root}>
      <span className="visually-hidden">Loading comments…</span>
      {Array.from({ length: count }, (_, index) => (
        <div aria-hidden="true" className={styles.comment} key={index}>
          <Shapes />
          {index === 1 ? (
            <div aria-hidden="true" className={styles.reply}>
              <Shapes />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  )
}
