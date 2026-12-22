import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Icon } from '@/components/design/ui/icon'
import { compactNumber } from '@/lib/format'

import styles from './comment-more.module.css'

interface CommentMoreProps {
  /** Where the link goes. */
  href: string
  /** How many replies are hidden. Missing or 0 means the thread goes on too deep to show here. */
  count?: number
  /** The replies are loading. */
  pending?: boolean
  /** Turns Next's prefetch off with `false`, for a link to the post it is shown on. */
  prefetch?: false
  /** Goes inside the link, such as an island that marks the link while its navigation is pending. */
  hint?: ReactNode
}

/**
 * A link at the end of a list of replies that loads more of them. It has no state and no
 * handlers: the parent adds the list item, and the link shows a count next to the plus icon or,
 * when the count is missing or 0, "Continue this thread". While pending, the text reads "Loading
 * replies..." and the link stays put.
 *
 * @summary the link that loads more replies in a thread
 */
export function CommentMore({
  count = 0,
  hint,
  href,
  pending = false,
  prefetch,
}: CommentMoreProps) {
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
      prefetch={prefetch}
    >
      <Icon name="add-circle" size={16} />
      <span className={styles.text}>{text}</span>
      {hint}
    </Link>
  )
}
