import type { ReactNode } from 'react'

import styles from './formatted-text.module.css'

/**
 * The formatted text of a post or comment: plain HTML tags styled as reddit.com styles them,
 * with a first paragraph, heading, quote or rule flush to the top and a last block flush to the
 * bottom. A list that comes first keeps the 4px above its first item. Pictures and GIFs inside
 * the text are 240px at most in a comment and as wide as the text in a post; `width` and `height`
 * on each hold its space before the file loads.
 *
 * @summary the formatted post and comment text
 */
export function FormattedText({
  place = 'comment',
  children,
}: {
  /** Where the text sits, which sets its size. It defaults to `comment`. */
  place?: 'comment' | 'post'
  /** Reddit's text, already made safe. */
  children: ReactNode
}) {
  return (
    <div className={styles.text} data-place={place}>
      {children}
    </div>
  )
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

/**
 * A spoiler: a solid bar over the text that opens on a click, tap or Space and stays open until it
 * is pressed again. It works without JavaScript, because a hidden checkbox holds the state, and
 * CSS finds it by `data-spoiler` only, so the same markup can come in an HTML string.
 *
 * @summary a text spoiler that opens on press
 */
export function Spoiler({ children }: { children: ReactNode }) {
  return (
    <label data-spoiler="">
      <input aria-label="Show spoiler" autoComplete="off" type="checkbox" />
      <span>{children}</span>
    </label>
  )
}
