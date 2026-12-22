import type { ReactNode } from 'react'

import styles from './feed-more.module.css'

/**
 * What sits under a feed while more posts load, when loading them fails, or at the end. The
 * loading, failed, and idle states share a 192px box so the page doesn't jump; the end is one
 * quiet line. An error whose end changes, such as a countdown, puts that part in `detail`.
 *
 * @summary the state below a feed's posts
 */
export function FeedMore({
  state,
  action,
  error = "Couldn't load more posts.",
  detail,
  notice,
}: {
  /** Where the next page stands, which decides what shows under the feed. */
  state: 'idle' | 'loading' | 'error' | 'end'
  /** The button or link for more, or to try again. */
  action?: ReactNode
  /** What the `error` state says. */
  error?: string
  /** Text after `error` that changes on screen, so it isn't announced. */
  detail?: ReactNode
  /** Announced politely when it appears in the `error` state, and not shown. */
  notice?: string
}) {
  if (state === 'end') {
    return <p className={styles.end}>You&apos;ve reached the end.</p>
  }

  return (
    <div className={styles.box}>
      <p className={styles.status} role="status">
        {state === 'loading' ? (
          <>
            <svg
              aria-hidden="true"
              className={styles.spinner}
              focusable="false"
              viewBox="0 0 40 40"
            >
              <circle className={styles.track} cx="20" cy="20" fill="none" r="16" strokeWidth="8" />
              <circle
                className={styles.arc}
                cx="20"
                cy="20"
                fill="none"
                pathLength="100"
                r="16"
                strokeDasharray="25 75"
                strokeWidth="8"
              />
            </svg>
            <span className="visually-hidden">Loading more…</span>
          </>
        ) : null}
        {state === 'error' && notice ? <span className="visually-hidden">{notice}</span> : null}
      </p>
      {state === 'error' ? (
        <>
          {detail ? (
            <p className={`${styles.error} ${styles.changing}`}>
              <span role="alert">{error}</span> {detail}
            </p>
          ) : (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          {action ? <div className={styles.action}>{action}</div> : null}
        </>
      ) : null}
    </div>
  )
}
