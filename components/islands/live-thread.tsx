'use client'

import {
  createContext,
  Fragment,
  startTransition,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { pollThreadLive, type LiveItem } from '@/app/actions/thread-live'
import { FoldPress } from '@/components/design/comments/fold-press'
import { LiveStatus, type LiveState } from '@/components/design/live/live-status'
import { Button } from '@/components/design/ui/button'
import { holdsInput, useHandover } from '@/components/islands/hooks/use-handover'
import { POLL_MS, usePolling } from '@/components/islands/hooks/use-polling'
import { MEDIA_WAITS } from '@/components/islands/media-tries'
import { usePullCount } from '@/components/islands/pulled'
import { ThreadMeProvider } from '@/components/islands/thread-me'
import styles from '@/components/live/live.module.css'
import { scrollRoot } from '@/lib/browser/scroll-root'
import { compactNumber, plural } from '@/lib/format'

/** Past this scroll offset, the reader is mid-page: new comments must not move what they see. */
const READING_OFFSET = 240

/** How long one poll's comments take to play out: most of the wait for the next poll. */
const SPREAD_MS = POLL_MS * 0.8
/** The most time between two comments posted in the same second. */
const MAX_GAP_MS = 400
/** New comments kept on the page. A game thread can add thousands in an evening. */
export const MAX_LIVE_COMMENTS = 200

const WATCH_WORDS: Partial<Record<LiveState, string>> = {
  live: 'Watching for new comments',
  paused: 'Not watching for new comments',
  unreachable: "Couldn't reach Reddit. Pause and resume to try again.",
}

interface Cursor {
  since: number
  seen: string[]
}

/**
 * When to show each of a poll's comments (oldest first), in ms from the first. They keep
 * the gaps they were posted with, squeezed to fit `SPREAD_MS`, so a busy thread reads as
 * a stream instead of a block every poll.
 */
export function paceComments(items: LiveItem[]): number[] {
  const first = items[0]?.createdUtc ?? 0
  const last = items.at(-1)?.createdUtc ?? 0
  const span = (last - first) * 1000
  const scale = span > SPREAD_MS ? SPREAD_MS / span : 1
  const gap = Math.min(MAX_GAP_MS, SPREAD_MS / items.length)
  let previous = -gap
  return items.map((item) => {
    previous = Math.max((item.createdUtc - first) * 1000 * scale, previous + gap)
    return previous
  })
}

function isHeld(id: string): boolean {
  return [...document.querySelectorAll(`[id="c-${id}"]`)].some(holdsInput)
}

interface Watch {
  /** The comments shown so far, newest first, at most `MAX_LIVE_COMMENTS`. */
  comments: LiveItem[]
  /** Older new comments were dropped to stay under the cap. */
  trimmed: boolean
  /** The post's body after an edit, or null while it is the one the page rendered. */
  body: { node: ReactNode } | null
  /** Reddit's comment total from the latest poll, or null before the first one. */
  numComments: number | null
  paused: boolean
  setPaused: (paused: boolean) => void
  gaveUp: boolean
  /** Why watching stopped for good, when the reader's session ended. */
  signedOut: string | null
  /** False once the thread no longer takes new comments, such as when it locks. */
  watching: boolean
  /** The thread's polls also ask for media Reddit was processing when the page was drawn. */
  awaitsMedia: boolean
  /** That media, once a poll finds it. */
  media: ReactNode
  /** The polls stopped asking for it, with nothing to show. */
  mediaOver: boolean
}

/** The default for a thread that draws no comments: one value, so it never reads as a change. */
const NOTHING_DRAWN: string[] = []

export const WatchContext = createContext<Watch | null>(null)

interface Props {
  id: string
  cursor: Cursor
  bodyHash: string
  /** The signed-in username, for a reply's pending item on a streamed comment. */
  me?: string
  /** Whether to poll. The thread stays under this island either way, so nothing remounts. */
  watching?: boolean
  /** The post's media is still processing. */
  awaitsMedia?: boolean
  children: ReactNode
}

/**
 * Watches a thread sorted by new. The server renders what a poll finds
 * (`pollThreadLive`); this island decides when to ask, and where the answer goes: new
 * comments into `LiveComments`, an edited post body into `LiveBody`.
 */
export function LiveThread({
  id,
  cursor,
  bodyHash,
  me = '',
  watching = true,
  awaitsMedia = false,
  children,
}: Props) {
  const [comments, setComments] = useState<LiveItem[]>([])
  const [body, setBody] = useState<Watch['body']>(null)
  const [paused, setPaused] = useState(false)
  const [numComments, setNumComments] = useState<number | null>(null)
  const [trimmed, setTrimmed] = useState(false)
  const [signedOut, setSignedOut] = useState<string | null>(null)
  const [media, setMedia] = useState<ReactNode>(null)
  const [mediaOver, setMediaOver] = useState(false)
  const mediaTries = useRef(0)
  const shown = useRef(0)
  const cursorRef = useRef(cursor)
  const hashRef = useRef(bodyHash)
  /** The comments still waiting their turn: each timer, and what it will do. */
  const queue = useRef(new Map<ReturnType<typeof setTimeout>, () => void>())
  /** When the comments already queued finish playing. */
  const queuedUntil = useRef(0)
  const holding = useRef(false)

  /** Shows every queued comment now: the cursor is already past them, so no poll brings them again. */
  const flush = (pending: Map<ReturnType<typeof setTimeout>, () => void>) => {
    for (const [timer, show] of pending) {
      clearTimeout(timer)
      show()
    }
    pending.clear()
    queuedUntil.current = 0
  }

  // Leaving the page (Activity hides it and keeps its state) must not drop the queue.
  const flushLatest = useRef(flush)
  useEffect(() => {
    const pending = queue.current
    const run = flushLatest.current
    return () => run(pending)
  }, [])

  // A pull to refresh read the post again: its count and body are newer than the last poll's.
  const pulls = usePullCount()
  const [polledAt, setPolledAt] = useState(pulls)
  if (polledAt !== pulls) {
    setPolledAt(pulls)
    setBody(null)
    setNumComments(null)
  }

  const play = (items: LiveItem[]) => {
    const oldestFirst = items.toReversed()
    const start = Math.max(Date.now(), queuedUntil.current)
    const delays = paceComments(oldestFirst)
    queuedUntil.current = start + (delays.at(-1) ?? 0)
    oldestFirst.forEach((item, index) => {
      // A transition lets the comment's ViewTransition play instead of popping in.
      const show = () => {
        shown.current += 1
        startTransition(() => {
          // The cap never drops a comment the reader is writing in.
          setComments((current) =>
            [item, ...current].filter(({ id }, index) => index < MAX_LIVE_COMMENTS || isHeld(id)),
          )
          if (shown.current > MAX_LIVE_COMMENTS) setTrimmed(true)
        })
      }
      // A poll that was under way when the reader paused shows what it found at once.
      const delay = holding.current ? 0 : start - Date.now() + (delays[index] ?? 0)
      if (delay <= 0) return show()
      const timer = setTimeout(() => {
        queue.current.delete(timer)
        show()
      }, delay)
      queue.current.set(timer, show)
    })
  }

  const gaveUp = usePolling(async () => {
    const wantsMedia = awaitsMedia && media === null && !mediaOver
    if (wantsMedia) mediaTries.current += 1
    const result = await pollThreadLive({
      id,
      cursor: cursorRef.current,
      bodyHash: hashRef.current,
      ...(wantsMedia ? { media: true } : {}),
    })
    if (!result.ok) {
      if (result.error.code !== 'SIGNED_OUT') return 'fail'
      setSignedOut(result.error.message)
      return 'stop'
    }
    setSignedOut(null)

    const {
      items,
      cursor: next,
      bodyHash: nextHash,
      body: changed,
      numComments: total,
    } = result.data
    setNumComments(total)
    if (wantsMedia) {
      const found = result.data.media
      if (found?.node) setMedia(found.node)
      else if (!found?.pending || mediaTries.current >= MEDIA_WAITS.length) setMediaOver(true)
    }
    cursorRef.current = next
    hashRef.current = nextHash
    if (changed) setBody(changed)
    if (items.length === 0 && !changed) return 'idle'
    if (items.length > 0) play(items)
    return 'continue'
  }, watching && !paused)

  const watch: Watch = {
    comments,
    trimmed,
    // A thread no longer watched shows what the page rendered, which is the newer.
    body: watching ? body : null,
    numComments: watching ? numComments : null,
    watching,
    paused,
    setPaused: (next) => {
      holding.current = next
      if (next) flush(queue.current)
      setPaused(next)
    },
    gaveUp,
    signedOut,
    awaitsMedia,
    media,
    mediaOver,
  }

  return (
    <WatchContext value={watch}>
      <ThreadMeProvider
        me={me}
        onDeleted={(thing) =>
          setComments((current) => current.filter((comment) => comment.id !== thing.slice(3)))
        }
      >
        {children}
      </ThreadMeProvider>
    </WatchContext>
  )
}

/** The post's body: what the server rendered, until a poll finds it edited. */
export function LiveBody({ children }: { children: ReactNode }) {
  const watch = useContext(WatchContext)
  return watch?.body ? watch.body.node : children
}

/**
 * The thread's comment count: what the page rendered, then Reddit's total from each
 * poll. With `hiddenClass` the noun is a span that class can hide on narrow screens.
 */
export function LiveCount({
  initial,
  noun,
  hiddenClass,
}: {
  initial: number
  noun: string
  hiddenClass?: string
}) {
  const count = useContext(WatchContext)?.numComments ?? initial
  if (!hiddenClass) return plural(count, noun)
  return (
    <>
      {compactNumber(count)}
      <span className={hiddenClass}>{` ${noun}${count === 1 ? '' : 's'}`}</span>
    </>
  )
}

/**
 * The comments that arrived since the page loaded, newest first, with the controls. They
 * appear one at a time, paced by `paceComments`. A reader down the page keeps their place: the browser's scroll
 * anchoring holds it where supported, and this scrolls by what was added where it isn't
 * (Safari). A click on a comment's header folds it, as in the page's own list.
 */
export function LiveComments({ rendered = NOTHING_DRAWN }: { rendered?: string[] }) {
  const watch = useContext(WatchContext)
  const root = useRef<HTMLDivElement>(null)
  const height = useRef<number | null>(null)
  const shows = useHandover(root, watch?.comments.map(({ id }) => id) ?? [], rendered)
  const comments = watch?.comments.filter(({ id }) => shows(id)) ?? []
  const listed = comments.map(({ id }) => id).join()
  const measured = useRef(listed)

  // The stream also grows without a render, as when a reply box opens in it. Zero is the page
  // being hidden, not the stream shrinking.
  useEffect(() => {
    if (!root.current) return
    const observer = new ResizeObserver(() => {
      const next = root.current?.offsetHeight
      if (next) height.current = next
    })
    observer.observe(root.current)
    return () => observer.disconnect()
  }, [])

  // Only a change to the list moves the page. The stream also grows when the reader opens a folded
  // comment in it, which the observer above measures.
  useLayoutEffect(() => {
    if (height.current !== null && measured.current === listed) return
    const next = root.current?.offsetHeight ?? 0
    const previous = height.current
    height.current = next
    measured.current = listed
    if (previous === null) return
    const anchored = 'overflowAnchor' in document.documentElement.style
    const scroller = scrollRoot(root.current)
    const scrolled = scroller ? scroller.scrollTop : window.scrollY
    if (next > previous && !anchored && scrolled > READING_OFFSET) {
      ;(scroller ?? window).scrollBy(0, next - previous)
    }
  })

  if (!watch) return null
  const { trimmed, paused, setPaused, gaveUp, signedOut, watching } = watch

  return (
    <div className={styles.watch} hidden={!watching && comments.length === 0} ref={root}>
      {watching ? (
        <LiveStatus
          action={
            <Button onClick={() => setPaused(!paused)} size="sm" variant="secondary">
              {paused ? 'Resume' : 'Pause'}
            </Button>
          }
          beside
          // Paused wins: a poll loop that gave up stays so until it resumes.
          state={paused ? 'paused' : signedOut || gaveUp ? 'unreachable' : 'live'}
          words={signedOut ? { ...WATCH_WORDS, unreachable: signedOut } : WATCH_WORDS}
        />
      ) : null}
      {comments.length > 0 ? (
        <>
          <ol className={styles.updates} role="list">
            {comments.map((comment) => (
              <Fragment key={comment.id}>{comment.node}</Fragment>
            ))}
          </ol>
          <FoldPress />
        </>
      ) : null}
      {trimmed ? (
        <p className={styles.trimmed}>
          Showing the newest {MAX_LIVE_COMMENTS} new comments. Reload the page to see the rest.
        </p>
      ) : null}
    </div>
  )
}
