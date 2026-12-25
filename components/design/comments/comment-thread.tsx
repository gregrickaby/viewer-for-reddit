import type { Route } from 'next'
import Link from 'next/link'
import { Children, isValidElement, type ReactNode } from 'react'

import { Notice } from '@/components/design/ui/notice'

import styles from './comment-thread.module.css'
import { FoldPress } from './fold-press'

interface CommentThreadProps {
  /** Names the list for screen readers, such as `Comments`. */
  label: string
  /** The top-level comments, each a `Comment` with its replies in its `replies` slot. */
  children: ReactNode
}

/**
 * The top-level comments of a post, in a list of their own with 16px between them. Each
 * comment brings its replies, so this only lists the first level. It has no state.
 * With JavaScript, a click on the header of any comment in the list folds or opens that comment,
 * except on a link or a button, or at the end of a text selection.
 * Its width decides how many levels of replies show, up to 4 under 768px and up to 10 from 768px,
 * so its parent must give it a width: it doesn't size to its content.
 *
 * @summary the list of top-level comments
 */
export function CommentThread({ children, label }: CommentThreadProps) {
  const items = Children.toArray(children)
  if (!items.length) return null
  return (
    <>
      <ul aria-label={label} className={styles.thread} role="list">
        {items.map((item, index) => (
          <li key={isValidElement(item) ? item.key : index}>{item}</li>
        ))}
      </ul>
      <FoldPress />
    </>
  )
}

/**
 * The notice above a single comment's thread, with a link to every comment on the post. It is a
 * plain link, so it works without JavaScript, and static text, so it has no live region.
 *
 * @summary the notice for a single comment thread
 */
export function SingleThreadNotice({ href, prefetch }: { href: string; prefetch?: false }) {
  return (
    <Notice>
      <span>
        You&apos;re viewing a single comment thread.{' '}
        <Link className={styles.notice} href={href as Route} prefetch={prefetch}>
          View all comments
        </Link>
      </span>
    </Notice>
  )
}
