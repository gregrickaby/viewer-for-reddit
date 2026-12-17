import type { Route } from 'next'
import Link from 'next/link'

import { Icon } from '@/components/design/icon'
import { compactNumber } from '@/lib/format'

import styles from './comment-more.module.css'

interface CommentMoreProps {
  /** Where the link goes. */
  href: string
  /** How many replies are hidden. Missing or 0 means the thread goes on too deep to show here. */
  count?: number
  /** The replies are loading. */
  pending?: boolean
}

/**
 * A link at the end of a list of replies that loads more of them. It has no state and no
 * handlers: the parent adds the list item, and the link shows a count next to the plus icon or,
 * when the count is missing or 0, "Continue this thread". While pending, the text reads "Loading
 * replies..." and the link stays put.
 *
 * @summary the link that loads more replies in a thread
 */
export function CommentMore({ count = 0, href, pending = false }: CommentMoreProps) {
  const text = pending
    ? 'Loading replies...'
    : count > 0
      ? `${compactNumber(count)} more ${count === 1 ? 'reply' : 'replies'}`
      : 'Continue this thread'
  return (
    <Link
      aria-busy={pending ? true : undefined}
      className={styles.more}
      data-comment-more=""
      data-pending={pending ? '' : undefined}
      href={href as Route}
    >
      <Icon name="add-circle" size={16} />
      <span className={styles.text}>{text}</span>
    </Link>
  )
}
