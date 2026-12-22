import type { ReactNode } from 'react'

import styles from './comment-sort-row.module.css'

/**
 * The row above a post's comments that holds the comment sort, and Summarize at its far end. The
 * page passes both as slots, so this only places them: 40px tall at least, centered and wrapping
 * when the row is narrow, 12px under what is above it and 16px above what follows.
 *
 * @summary the row that holds the comment sort
 */
export function CommentSortRow({
  children,
}: {
  /** The sort control, then the summary's button or panel. */
  children: ReactNode
}) {
  return <div className={styles.row}>{children}</div>
}
