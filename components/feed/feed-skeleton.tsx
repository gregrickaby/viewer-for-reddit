import styles from './feed.module.css'
import { PostCardSkeleton } from './post-card'
import { SortTabsSkeleton } from './sort-tabs'

/** The old-style feed's placeholder, for the pages that still draw posts as the old cards. */
export function FeedSkeleton() {
  return (
    <div aria-busy="true" className={styles.feed}>
      <span className="visually-hidden">Loading posts…</span>
      <SortTabsSkeleton />
      <ol aria-hidden="true" className={styles.items} role="list">
        {[0, 1, 2].map((index) => (
          <li className={styles.item} key={index}>
            <PostCardSkeleton />
          </li>
        ))}
      </ol>
    </div>
  )
}
