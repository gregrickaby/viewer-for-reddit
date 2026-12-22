import { Icon } from '@/components/design/ui/icon'

import styles from './pull-refresh.module.css'

export type PullState = 'pulling' | 'ready' | 'refreshing' | 'updated'

const WORDS: Record<PullState, string> = {
  pulling: 'Pull to refresh',
  ready: 'Let go to refresh',
  refreshing: 'Refreshing…',
  updated: 'Updated',
}

/**
 * The gap that pull to refresh opens above a feed: a ring that fills as the pull goes and turns
 * while the page loads, with a few words. It is decoration for the eye; whoever shows it
 * announces "Updated" to screen readers, and says why in a pop-up when the read fails.
 *
 * @summary the gap above a feed while it is pulled and refreshed
 */
export function PullRefresh({
  state,
  height,
  settling = false,
}: {
  /** How far the pull has got, which picks what shows. */
  state: PullState
  /** The gap's height in pixels. 64 once let go. */
  height: number
  /** Animates a change of height. Leave it off while the finger is moving the gap. */
  settling?: boolean
}) {
  // How much of the ring is drawn, out of 100.
  const drawn =
    state === 'refreshing' ? 25 : state === 'ready' ? 100 : Math.min(100, (height / 64) * 100)
  return (
    <div
      aria-hidden="true"
      className={`${styles.gap}${settling ? ` ${styles.settling}` : ''}`}
      data-pull-gap=""
      data-state={state}
      style={{ height }}
    >
      {state === 'updated' ? (
        <Icon name="check" size={24} />
      ) : (
        <svg
          className={state === 'refreshing' ? `${styles.ring} ${styles.spin}` : styles.ring}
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
            strokeDasharray={`${drawn} ${100 - drawn}`}
            strokeWidth="8"
          />
        </svg>
      )}
      <span>{WORDS[state]}</span>
    </div>
  )
}
