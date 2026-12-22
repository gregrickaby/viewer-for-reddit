import styles from './feed-skeleton.module.css'

/**
 * Three placeholders shaped like the feed's posts, with one busy label for assistive
 * technology. The card view is a post with a picture, the size of most posts in Best and Hot: a
 * header row, a title of one line (two under 768px), a picture box three quarters as high as
 * wide up to 540px, and a row of three pills. The compact view matches a compact row: the
 * community line, the title, the picture and the action row. When the reader allows motion, one
 * soft band sweeps across all the shapes in step.
 *
 * @summary three loading placeholders for the feed
 */
export function FeedSkeleton({
  view = 'card',
}: {
  /** Which card shape to stand in for. It defaults to `card`. */
  view?: 'card' | 'compact'
}) {
  return (
    <div aria-busy="true" className={styles.root}>
      <span className="visually-hidden">Loading posts…</span>
      {[0, 1, 2].map((index) =>
        view === 'compact' ? (
          <div aria-hidden="true" className={styles.compact} key={index}>
            <span className={styles.compactHeader}>
              <span className={`skeleton-sweep ${styles.shape} ${styles.compactAvatar}`} />
              <span className={`skeleton-sweep ${styles.shape} ${styles.compactByline}`} />
            </span>
            <span className={`skeleton-sweep ${styles.shape} ${styles.picture}`} />
            <span className={styles.compactText}>
              <span className={`skeleton-sweep ${styles.shape} ${styles.compactTitle}`} />
            </span>
            <span className={styles.compactActions}>
              <span
                className={`skeleton-sweep ${styles.shape} ${styles.compactAction} ${styles.medium}`}
              />
              <span
                className={`skeleton-sweep ${styles.shape} ${styles.compactAction} ${styles.small}`}
              />
            </span>
          </div>
        ) : (
          <div aria-hidden="true" className={styles.card} key={index}>
            <span className={styles.top}>
              <span className={`skeleton-sweep ${styles.shape} ${styles.avatar}`} />
              <span className={`skeleton-sweep ${styles.shape} ${styles.byline}`} />
            </span>
            <span className={styles.title}>
              <span className={`skeleton-sweep ${styles.shape} ${styles.titleLine}`} />
              <span
                className={`skeleton-sweep ${styles.shape} ${styles.titleLine} ${styles.titleSecond}`}
              />
            </span>
            <span className={`skeleton-sweep ${styles.shape} ${styles.media}`} />
            <span className={styles.actions}>
              <span className={`skeleton-sweep ${styles.shape} ${styles.pill} ${styles.vote}`} />
              <span
                className={`skeleton-sweep ${styles.shape} ${styles.pill} ${styles.comments}`}
              />
              <span className={`skeleton-sweep ${styles.shape} ${styles.pill} ${styles.share}`} />
            </span>
          </div>
        ),
      )}
    </div>
  )
}
