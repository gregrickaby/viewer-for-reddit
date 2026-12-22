import type { ReactNode } from 'react'

import styles from './comment-sort-row.module.css'

/**
 * The row above a post's comments that holds the comment sort. The page passes the sort menu as
 * a slot, so this only places it: 40px tall at least, with the menu centered and wrapping when
 * the row is narrow, 12px under the post and 16px above the comments.
 *
 * @summary the row that holds the comment sort
 */
export function CommentSortRow({
  children,
}: {
  /** The sort control. */
  children: ReactNode
}) {
  return <div className={styles.row}>{children}</div>
}
