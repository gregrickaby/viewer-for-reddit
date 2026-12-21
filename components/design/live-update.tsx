import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import styles from './live-update.module.css'

interface LiveUpdateProps {
  /** The author's name without `u/`. Null shows no author. */
  author?: string | null
  /** Where the author's name goes, such as `/user/fernfan`. Without it the name is plain text. */
  authorHref?: string
  /** How long ago the update was posted, as a slot: a client island may keep it counting. */
  time: ReactNode
  /** The update was struck: its text is crossed out and "Struck" shows in the line above it. */
  struck?: boolean
  /** The update's text, as a slot: `RedditHtml` in the app. */
  children?: ReactNode
}

/**
 * One update of a live thread, as a list item: a line with the time, the author and, when
 * struck, the word "Struck", then the text. The caller owns the list. Long words and links wrap.
 *
 * @summary one update in a live thread
 */
export function LiveUpdate({
  author,
  authorHref,
  time,
  struck = false,
  children,
}: LiveUpdateProps) {
  return (
    <li className={styles.root} data-struck={struck || undefined}>
      <p className={styles.meta}>
        {time}
        {author ? (
          authorHref ? (
            <Link
              className={styles.author}
              href={authorHref as Route}
              transitionTypes={['nav-forward']}
            >
              u/{author}
            </Link>
          ) : (
            <span>u/{author}</span>
          )
        ) : null}
        {struck ? <span>Struck</span> : null}
      </p>
      {children ? <div className={styles.body}>{children}</div> : null}
    </li>
  )
}
