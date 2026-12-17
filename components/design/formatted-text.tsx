import type { ReactNode } from 'react'

import styles from './formatted-text.module.css'

/**
 * The formatted text of a post or comment: plain HTML tags styled as reddit.com styles them,
 * with a first paragraph, heading, quote or rule flush to the top and a last block flush to the
 * bottom. A list that comes first keeps the 4px above its first item.
 *
 * @summary the formatted post and comment text
 */
export function FormattedText({ children }: { children: ReactNode }) {
  return <div className={styles.text}>{children}</div>
}

/**
 * The scrolling box around a table, so a wide table scrolls on its own instead of widening the
 * page. It takes focus so the keyboard can scroll it, and the label names it for screen readers.
 *
 * @summary a keyboard-scrollable box for a table
 */
export function TableScroll({
  label = 'Table',
  children,
}: {
  label?: string
  children: ReactNode
}) {
  return (
    <div aria-label={label} data-table-scroll="" role="region" tabIndex={0}>
      {children}
    </div>
  )
}
