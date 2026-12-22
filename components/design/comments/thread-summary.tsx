import type { ReactNode } from 'react'

import { Button } from '@/components/design/ui/button'
import { Icon } from '@/components/design/ui/icon'
import { Tooltip } from '@/components/design/ui/tooltip'

import styles from './thread-summary.module.css'

/**
 * The gray Summarize button, with a tooltip that says where the summary is made, and a note under
 * it on a device that hasn't downloaded the model.
 *
 * @summary the button that asks for a thread summary
 */
export function SummaryButton({
  firstTime = false,
  onClick,
}: {
  /** The first summary downloads a model, and the button says so. */
  firstTime?: boolean
  onClick: () => void
}) {
  return (
    <>
      <div className={styles.start}>
        <Tooltip text="Uses your browser's built-in AI, like Google Chrome's. Comments stay on your device.">
          <Button onClick={onClick} size="sm" variant="secondary">
            Summarize
          </Button>
        </Tooltip>
      </div>
      {firstTime ? (
        <p className={`${styles.note} ${styles.firstTime}`}>
          The first summary downloads a model to this device.
        </p>
      ) : null}
    </>
  )
}

/**
 * A thread's summary: a gray panel with a close button, then the download bar, "Summarizing…"
 * or the points, and what they cover. The heading takes focus from script.
 *
 * @summary the panel that shows a thread summary
 */
export function SummaryPanel({
  busy = false,
  coverage,
  download,
  headingId,
  onClose,
  points,
}: {
  /** Points are still arriving, so they aren't announced yet. */
  busy?: boolean
  /** What the points were made from. */
  coverage?: ReactNode
  /** How much of the model has downloaded, from 0 to 1. Leave it out once it is here. */
  download?: number
  /** The heading's id, which names the panel. It must be unique on the page. */
  headingId: string
  /** Called by the panel's close button. */
  onClose: () => void
  /** The summary's points so far. */
  points: string[]
}) {
  return (
    <section aria-labelledby={headingId} className={styles.panel}>
      <header className={styles.header}>
        <h3 className={styles.title} id={headingId} tabIndex={-1}>
          Summary
        </h3>
        <button
          aria-label="Close summary"
          className={styles.close}
          onClick={onClose}
          title="Close summary"
          type="button"
        >
          <Icon name="close" size={16} />
        </button>
      </header>

      {download === undefined ? null : (
        <div className={styles.download}>
          {/* Announced once; the progress bar carries the number. */}
          <p role="status">
            Downloading the summary model{' '}
            <span aria-hidden="true">{Math.round(download * 100)}%</span>
          </p>
          <progress
            aria-label="Summary model download"
            className={styles.progress}
            max={1}
            value={download}
          />
        </div>
      )}

      {/* Busy holds the announcement until every point has arrived. */}
      <div aria-busy={busy} aria-live="polite">
        {points.length > 0 ? (
          <ul className={styles.points}>
            {points.map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ul>
        ) : busy && download === undefined ? (
          <p className={styles.working}>Summarizing…</p>
        ) : null}
      </div>

      {coverage ? <p className={styles.note}>{coverage}</p> : null}
      <p className={styles.note}>Made on this device by your browser. It can be wrong.</p>
    </section>
  )
}
