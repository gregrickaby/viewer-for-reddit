import type { ReactNode } from 'react'

import styles from './empty-state.module.css'

/**
 * A centered message for an empty feed or a section that couldn't load: a heading, a line of
 * explanation, and an optional action. Set `alert` when it appears because a section failed: the title and text are announced, the action isn't. `alert="title"` announces the title alone, for text that keeps changing.
 *
 * @summary the centered message for an empty or failed section
 */
export function EmptyState({
  title,
  children,
  action,
  headingLevel = 2,
  alert = false,
}: {
  /** The heading, which says what is missing. */
  title: ReactNode
  /** The text under the heading. */
  children: ReactNode
  /** A button or link under the text. */
  action?: ReactNode
  /** The heading's level. It defaults to 2. */
  headingLevel?: 1 | 2 | 3
  /**
   * Screen readers announce the message as it appears, for a failure. `title` leaves the text out,
   * so a countdown isn't read out at each tick.
   */
  alert?: boolean | 'title'
}) {
  const Heading = headingLevel === 1 ? 'h1' : headingLevel === 3 ? 'h3' : 'h2'

  const changing = alert === 'title'
  const body = (
    <div className={changing ? `${styles.body} ${styles.changing}` : styles.body}>{children}</div>
  )

  return (
    <div className={styles.root}>
      <div role={alert ? 'alert' : undefined}>
        <Heading className={styles.title}>{title}</Heading>
        {changing ? null : body}
      </div>
      {changing ? body : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  )
}
