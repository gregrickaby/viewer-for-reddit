import type { ReactNode } from 'react'

import { plural } from '@/lib/format'

import styles from './live-status.module.css'

export type LiveState = 'live' | 'paused' | 'ended' | 'unreachable'

const WORDS: Record<LiveState, string> = {
  live: 'Live',
  paused: 'Paused',
  ended: 'This live thread has ended.',
  unreachable: "Can't reach Reddit. Live updates stopped. Reload the page to start them again.",
}

interface LiveStatusProps {
  /** Watching, paused by the reader, ended, or stopped because Reddit couldn't be reached. */
  state: LiveState
  /** How many people are watching. Null leaves it out; it shows only while live or paused. */
  viewers?: number | null
  /** The Pause or Resume control, as a slot at the end of the line. */
  action?: ReactNode
  /** Other words for a state, such as a comment thread's. */
  words?: Partial<Record<LiveState, string>>
  /** Lets a long sentence wrap beside the control instead of pushing it to the next line. */
  beside?: boolean
}

/**
 * The line under a live thread's title: a dot and a word for the state, then the viewer count,
 * then the Pause or Resume control. A change of state is announced politely; the viewer count
 * sits outside the announced part, so a new count is not read out.
 *
 * @summary the status line of a live thread
 */
export function LiveStatus({ state, viewers = null, action, words, beside }: LiveStatusProps) {
  const showViewers = viewers && (state === 'live' || state === 'paused')

  return (
    <div className={beside ? `${styles.root} ${styles.beside}` : styles.root}>
      <p aria-live="polite" className={styles.status} role="status">
        {state === 'live' ? <span aria-hidden="true" className={styles.dot} /> : null}
        {state === 'paused' ? <span aria-hidden="true" className={styles.dotOff} /> : null}
        {words?.[state] ?? WORDS[state]}
      </p>
      {showViewers ? <span className={styles.viewers}>· {plural(viewers, 'viewer')}</span> : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  )
}
