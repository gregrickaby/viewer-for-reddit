import { Logo } from '@/components/brand/logo'
import { Icon } from '@/components/design/ui/icon'

import styles from './sample-feed.module.css'

const SORTS = ['Best', 'Hot', 'New', 'Top', 'Rising'] as const

interface SamplePost {
  /** The community name without the `r/` prefix. */
  community: string
  /** The age as it reads on screen, such as `5h`. */
  age: string
  title: string
  /** The score as it reads on screen, such as `2.4K`. */
  score: string
  /** The comment count as it reads on screen. */
  comments: string
}

interface SampleFeedProps {
  /** Where the picture goes, such as sign-in. It is a plain link, so a route handler works. */
  href: string
  /** The link's accessible name. */
  label: string
  /** The invented posts to draw. */
  posts: readonly SamplePost[]
}

/**
 * A framed picture of the app: a search bar, the sorts, and invented text posts drawn like post
 * cards. One empty link covers the whole picture, so its name is its label alone, and everything
 * under it is hidden from screen readers.
 *
 * @summary a sketch of the feed drawn as one link, for signed-out readers
 */
export function SampleFeed({ href, label, posts }: SampleFeedProps) {
  return (
    <div className={styles.feed}>
      <span aria-hidden="true" className={styles.chrome}>
        <span className={styles.bar}>
          <Logo size={22} />
          <span>Search Reddit</span>
        </span>
        <span className={styles.sorts}>
          {SORTS.map((sort, index) => (
            <span
              className={index === 0 ? `${styles.sort} ${styles.current}` : styles.sort}
              key={sort}
            >
              {sort}
            </span>
          ))}
        </span>
      </span>
      <a aria-label={label} className={styles.cover} href={href} />
      {posts.map((post) => (
        <div aria-hidden="true" className={styles.post} key={post.title}>
          <span className={styles.header}>
            <span className={styles.community}>
              <Icon name="community-fill" size={24} />
            </span>
            <span className={styles.name}>r/{post.community}</span>
            <span>• {post.age}</span>
          </span>
          <span className={styles.title}>{post.title}</span>
          <span className={styles.actions}>
            <span className={styles.vote}>
              <span className={styles.arrow}>
                <Icon name="upvote" size={16} />
              </span>
              {post.score}
              <span className={styles.arrow}>
                <Icon name="downvote" size={16} />
              </span>
            </span>
            <span className={styles.comments}>
              <Icon name="comment" size={16} />
              {post.comments}
            </span>
          </span>
        </div>
      ))}
    </div>
  )
}
