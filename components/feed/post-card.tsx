import styles from './post-card.module.css'

/** Mirrors the card's layout exactly, so the swap causes no layout shift. */
export function PostCardSkeleton({ layout }: { layout?: 'post' }) {
  return (
    <div aria-hidden="true" className={styles.card} data-layout={layout}>
      <div className={styles.votes}>
        <span className={`skeleton ${styles.voteSkeleton}`} />
      </div>
      <div className={styles.body}>
        <span className={`skeleton ${styles.metaSkeleton}`} />
        <span className={`skeleton ${styles.titleSkeleton}`} />
        <span className={`skeleton ${styles.titleSkeleton} ${styles.short}`} />
        <span className={`skeleton ${styles.mediaSkeleton}`} />
      </div>
    </div>
  )
}
