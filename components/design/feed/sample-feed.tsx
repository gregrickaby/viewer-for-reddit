import { Icon } from '@/components/design/ui/icon'

import styles from './sample-feed.module.css'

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
 * A picture of a feed: invented text posts drawn like post cards, one column on phones and three
 * across from 768px. One empty link covers the whole picture, so its name is its label alone, and
 * the posts under it are hidden from screen readers.
 *
 * @summary sample posts drawn as one link, for signed-out readers
 */
export function SampleFeed({ href, label, posts }: SampleFeedProps) {
  return (
    <div className={styles.feed}>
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
