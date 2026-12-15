import type { Layout } from '@/lib/settings'
import type { ListItem } from '@/lib/view-models'

import { CommentCard } from './comment-card'
import styles from './feed.module.css'
import { PostCard } from './post-card'

/** A mixed list of posts and comments (saved items, profiles). */
export function ItemList({
  items,
  now,
  blurNsfw,
  layout,
  empty,
}: {
  items: ListItem[]
  now: number
  blurNsfw: boolean
  layout: Layout
  empty: { title: string; detail: string }
}) {
  if (items.length === 0) {
    return (
      <div className={styles.notice}>
        <p className={styles.noticeTitle}>{empty.title}</p>
        <p>{empty.detail}</p>
      </div>
    )
  }
  return (
    <ol className={styles.items} role="list">
      <ListItems blurNsfw={blurNsfw} items={items} layout={layout} now={now} />
    </ol>
  )
}

/** The `<li>`s of a mixed list: rendered by the page and by each infinite-scroll page. */
export function ListItems({
  items,
  now,
  blurNsfw,
  layout,
}: {
  items: ListItem[]
  now: number
  blurNsfw: boolean
  layout: Layout
}) {
  return items.map((item) => (
    <li
      className={
        item.kind === 'post'
          ? `${styles.item} ${styles.post}${layout === 'compact' ? ` ${styles.compactPost}` : ''}`
          : styles.item
      }
      key={item.kind === 'post' ? item.post.fullname : item.comment.fullname}
    >
      {item.kind === 'post' ? (
        <PostCard blurNsfw={blurNsfw} layout={layout} now={now} post={item.post} showSubreddit />
      ) : (
        <CommentCard comment={item.comment} now={now} />
      )}
    </li>
  ))
}

/** The fullname of the first item, the cursor for "Previous". */
export function firstFullname(items: ListItem[]): string | undefined {
  const first = items[0]
  if (!first) return undefined
  return first.kind === 'post' ? first.post.fullname : first.comment.fullname
}
