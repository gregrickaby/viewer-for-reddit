import type { ReactNode } from 'react'

import styles from './media-reveal.module.css'

export type RevealReason = 'nsfw' | 'spoiler' | null

/**
 * NSFW and spoiler reveal: a native <details>. Closed content
 * isn't rendered, so the real media isn't requested until the user reveals it.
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
          Show
        </span>
      </summary>
      {children}
    </details>
  )
}
