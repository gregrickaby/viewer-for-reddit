import type { ReactNode } from 'react'

import styles from './media-reveal.module.css'

export type RevealReason = 'nsfw' | 'spoiler' | null

/**
 * NSFW and spoiler reveal: a native <details>. Open, the same summary stays as "Hide".
 * A closed <details> doesn't stop a video from loading, so put only lazy pictures and
 * covered loops (`coverLoops`) inside.
 */
export function MediaReveal({
  reason,
  children,
}: {
  reason: 'nsfw' | 'spoiler'
  children: ReactNode
}) {
  return (
    <details className={styles.reveal}>
      <summary className={styles.revealSummary}>
        <span className={styles.placeholder} />
        <span className={styles.revealLabel}>
          <span className={reason === 'nsfw' ? styles.nsfw : styles.spoiler}>
            {reason === 'nsfw' ? 'NSFW' : 'Spoiler'}
          </span>
          {/* oxlint-disable-next-line jsx-a11y/control-has-associated-label -- the summary's text is these spans */}
          <span className={styles.showLabel}>Show</span>
          <span className={styles.hideLabel}>Hide</span>
        </span>
      </summary>
      {children}
    </details>
  )
}
