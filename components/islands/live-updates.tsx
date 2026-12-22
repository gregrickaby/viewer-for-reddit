'use client'

import { Fragment, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'

import { loadOlderLive, pollLive } from '@/app/actions/live'
import { FeedMore } from '@/components/design/feed/feed-more'
import { LiveStatus, type LiveState } from '@/components/design/live/live-status'
import { Button } from '@/components/design/ui/button'
import { usePolling } from '@/components/islands/hooks/use-polling'
import { LiveEmpty } from '@/components/live/live-empty'
import styles from '@/components/live/live-page.module.css'
import { scrollToTop } from '@/lib/browser/scroll-to-top'
import { plural } from '@/lib/format'

/** The thread is re-read (state, viewers) on every fourth poll, about once a minute. */
const META_EVERY = 4
/** Past this scroll offset, new updates wait behind a button instead of pushing the page down. */
const READING_OFFSET = 240
/** New updates kept above the first page. A long event can post hundreds. */
export const MAX_LIVE_UPDATES = 200

interface Batch {
  id: number
  items: ReactNode
  count: number
  shown: boolean
}
type Older = 'idle' | 'loading' | 'error'

/** Drops the oldest batches past `MAX_LIVE_UPDATES`, always keeping the newest one. */
export function capBatches(batches: Batch[]): Batch[] {
  let total = 0
  return batches.filter((batch, index) => {
    total += batch.count
    return index === 0 || total <= MAX_LIVE_UPDATES
  })
}

/** New updates, newest batch first, and whether older ones were dropped. */
interface Added {
  batches: Batch[]
  trimmed: boolean
}

interface Props {
  id: string
  live: boolean
  viewers: number | null
  /** The thread had no updates when the page was drawn. */
  empty: boolean
  /** The newest rendered update's cursor, or null for an empty thread. */
  newest: string | null
  /** The cursor for updates older than the first page. */
  older: string | null
  /** The first page, server-rendered as list items. */
  children: ReactNode
}

/**
 * The status line and updates of a live thread. The server renders every update (`pollLive`,
 * `loadOlderLive`); this island only decides when to ask and where to put the answer. New
 * updates go above the first page, unless the reader has scrolled away from the top.
 */
export function LiveUpdates(props: Props) {
  // Held here, so a new first page doesn't start a paused reader watching again.
  const [paused, setPaused] = useState(false)
  // A new first page (a revisit, a refresh) already holds what the polls added, so it starts over.
  return <Updates key={props.newest} {...props} paused={paused} setPaused={setPaused} />
}

function Updates({
  id,
  live,
  viewers,
  empty,
  newest,
  older,
  children,
  paused: readerPaused,
  setPaused: setReaderPaused,
}: Props & { paused: boolean; setPaused: (paused: boolean) => void }) {
  const [{ batches, trimmed }, setAdded] = useState<Added>({ batches: [], trimmed: false })
  const [olderPages, setOlderPages] = useState<ReactNode[]>([])
  const [cursor, setCursor] = useState<string | null>(older)
  const [olderStatus, setOlderStatus] = useState<Older>('idle')
  const [state, setState] = useState({ live, viewers })
  /** Why watching stopped for good, when the reader's session ended. */
  const [signedOut, setSignedOut] = useState<string | null>(null)
  const newestRef = useRef(newest)
  const batchId = useRef(0)
  const list = useRef<HTMLOListElement>(null)

  const gaveUp = usePolling(
    async (count) => {
      const result = await pollLive({
        id,
        before: newestRef.current,
        meta: count % META_EVERY === 0,
      })
      if (!result.ok) {
        if (result.error.code !== 'SIGNED_OUT') return 'fail'
        setSignedOut(result.error.message)
        return 'stop'
      }

      const { items, count: added, newest: latest, event } = result.data
      if (added > 0 && latest) {
        newestRef.current = latest
        const atTop = window.scrollY <= READING_OFFSET
        batchId.current += 1
        const batch = { id: batchId.current, items, count: added, shown: atTop }
        setAdded((current) => {
          const next = [batch, ...current.batches]
          const kept = capBatches(atTop ? next.map((each) => ({ ...each, shown: true })) : next)
          return { batches: kept, trimmed: current.trimmed || kept.length < next.length }
        })
      }
      if (event) setState(event)
      if (event && !event.live) return 'stop'
      return added > 0 ? 'continue' : 'idle'
    },
    state.live && !readerPaused && !signedOut,
  )

  const waiting = batches.reduce((total, batch) => total + (batch.shown ? 0 : batch.count), 0)
  const hasUpdates = !empty || batches.length > 0
  const status: LiveState = !state.live
    ? 'ended'
    : gaveUp || signedOut
      ? 'unreachable'
      : readerPaused
        ? 'paused'
        : 'live'

  function showWaiting() {
    flushSync(() => {
      setAdded((current) => ({
        ...current,
        batches: current.batches.map((batch) => ({ ...batch, shown: true })),
      }))
    })
    // The button is gone now, so focus goes to the first new update instead of the page.
    const first = list.current?.firstElementChild
    if (first instanceof HTMLElement) {
      first.tabIndex = -1
      first.focus({ preventScroll: true })
    }
    scrollToTop(list.current)
  }

  async function loadOlder(event: MouseEvent<HTMLButtonElement>) {
    // Busy, not disabled, so the button keeps keyboard focus; a second press does nothing.
    if (!cursor || olderStatus === 'loading') return
    const button = event.currentTarget
    setOlderStatus('loading')
    // A dropped connection rejects instead of returning an error result.
    const result = await loadOlderLive({ id, after: cursor }).catch(() => null)
    if (!result?.ok) return setOlderStatus('error')
    const last = list.current?.lastElementChild
    const focused = document.activeElement === button
    flushSync(() => {
      setOlderPages((current) => [...current, result.data.items])
      setCursor(result.data.after)
      setOlderStatus('idle')
    })
    // The last page takes the button with it, so focus goes to the first update it added.
    let added = last?.nextElementSibling
    // The first older page comes in behind the marker of where the older ones start.
    if (added?.hasAttribute('data-later-page')) added = added.nextElementSibling
    if (!result.data.after && focused && added instanceof HTMLElement) {
      added.tabIndex = -1
      added.focus()
    }
  }

  return (
    <>
      <div className={styles.statusLine}>
        <span aria-live="polite" className="visually-hidden">
          {waiting > 0 ? `${plural(waiting, 'new update')} waiting` : ''}
        </span>
        <LiveStatus
          action={
            state.live && !gaveUp && !signedOut ? (
              <Button onClick={() => setReaderPaused(!readerPaused)} size="sm" variant="secondary">
                {readerPaused ? 'Resume' : 'Pause'}
              </Button>
            ) : null
          }
          state={status}
          viewers={state.viewers}
          words={signedOut ? { unreachable: signedOut } : undefined}
        />
      </div>
      {waiting > 0 ? (
        <div className={styles.waiting}>
          <Button onClick={showWaiting} size="sm">
            Show {plural(waiting, 'new update')}
          </Button>
        </div>
      ) : null}
      {hasUpdates ? (
        <ol className={styles.updates} ref={list} role="list">
          {batches
            .filter((batch) => batch.shown)
            .map((batch) => (
              <Fragment key={batch.id}>{batch.items}</Fragment>
            ))}
          {trimmed ? (
            <li className={styles.trimmed}>
              Older updates from this visit were removed. Reload the page to see every update.
            </li>
          ) : null}
          {children}
          {/* Where the older pages start: a reader above it can take an app update. */}
          {olderPages.length > 0 ? <li aria-hidden="true" data-later-page="" /> : null}
          {olderPages.map((items, index) => (
            <Fragment key={index}>{items}</Fragment>
          ))}
        </ol>
      ) : (
        <LiveEmpty live={state.live} />
      )}
      {cursor ? (
        <div className={styles.more}>
          <Button
            aria-busy={olderStatus === 'loading' || undefined}
            aria-disabled={olderStatus === 'loading' || undefined}
            onClick={loadOlder}
            size="sm"
            variant="secondary"
          >
            {olderStatus === 'loading' ? 'Loading…' : 'Load older updates'}
          </Button>
          {olderStatus === 'error' ? (
            <p className={styles.error} role="alert">
              Couldn&apos;t load older updates. Try again.
            </p>
          ) : null}
        </div>
      ) : hasUpdates ? (
        <FeedMore state="end" />
      ) : null}
    </>
  )
}
