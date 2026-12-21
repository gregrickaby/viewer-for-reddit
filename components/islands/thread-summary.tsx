'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { datadogLogs } from '@datadog/browser-logs'

import { plural } from '@/lib/format'
import {
  fitSummaryInput,
  parseKeyPoints,
  SUMMARY_MIN_COMMENTS,
  type SummaryComment,
} from '@/lib/thread-summary'
import { toast } from '@/lib/toasts'

import styles from './thread-summary.module.css'

// Chrome's built-in Summarizer (https://developer.chrome.com/docs/ai/summarizer-api).
// TypeScript's DOM types don't have it yet, so these cover only what this island uses.
type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available'

interface DownloadMonitor {
  addEventListener(type: 'downloadprogress', listener: (event: { loaded: number }) => void): void
}

interface SummarizerOptions {
  type: 'key-points'
  format: 'plain-text'
  length: 'medium'
  sharedContext?: string
  expectedInputLanguages: string[]
  outputLanguage: string
  monitor?: (monitor: DownloadMonitor) => void
  signal?: AbortSignal
}

interface Summarizer {
  inputQuota: number
  measureInputUsage(input: string, options?: { signal?: AbortSignal }): Promise<number>
  summarizeStreaming(input: string, options?: { signal?: AbortSignal }): AsyncIterable<string>
  destroy(): void
}

interface SummarizerApi {
  availability(options: SummarizerOptions): Promise<Availability>
  create(options: SummarizerOptions): Promise<Summarizer>
}

// The model reads and writes en, es, ja, de, and fr; naming the languages up front lets Chrome
// say early whether this device can serve them.
const OPTIONS: SummarizerOptions = {
  type: 'key-points',
  format: 'plain-text',
  length: 'medium',
  expectedInputLanguages: ['en'],
  outputLanguage: 'en',
}

const SHARED_CONTEXT =
  'A Reddit post and its comments. Summarize what the commenters say, not the post alone.'

type Phase =
  | { kind: 'idle' }
  | { kind: 'downloading'; loaded: number }
  | { kind: 'summarizing' }
  | { kind: 'done' }

function getSummarizerApi(): SummarizerApi | undefined {
  return (globalThis as { Summarizer?: SummarizerApi }).Summarizer
}

function subscribe() {
  return () => {}
}

/** Text as a reader sees it before revealing anything: spoilers stay hidden from the model too. */
function textOf(element: Element | null | undefined): string {
  if (!element) return ''
  const copy = element.cloneNode(true) as Element
  for (const spoiler of copy.querySelectorAll('[data-spoiler]')) spoiler.replaceWith('[spoiler]')
  return copy.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

/**
 * The post body and the comment tree as rendered. Comments the live poll adds carry the same
 * hooks, so they're read too; removed comments have no text and are skipped. Next keeps pages
 * you left in the document, hidden, so this reads only from the island's own page.
 */
function readThread(
  island: HTMLElement,
  postId: string,
): { body: string; comments: SummaryComment[] } {
  const section = island.closest('section')
  const page = section?.parentElement
  const post = page
    ?.querySelector(`[id="post-title-${postId}"], [id="post-${postId}-title"]`)
    ?.closest('article')
  const comments: SummaryComment[] = []
  for (const article of section?.querySelectorAll<HTMLElement>('article[data-comment-depth]') ??
    []) {
    // Replies nest inside their parent's article; skip their bodies.
    const body = [...article.querySelectorAll('[data-reddit-html]')].find(
      (element) => element.closest('article') === article,
    )
    const text = textOf(body)
    if (!text) continue
    const { commentAuthor, commentDepth, commentScore } = article.dataset
    comments.push({
      author: commentAuthor || null,
      score: commentScore === undefined || commentScore === 'hidden' ? null : Number(commentScore),
      depth: Number(commentDepth),
      text,
    })
  }
  return { body: textOf(post?.querySelector('[data-reddit-html]')), comments }
}

/**
 * Summarizes the comments on the page into key points, on the reader's device, in
 * browsers with Chrome's built-in Summarizer. Elsewhere, and on short threads, it
 * renders nothing. Nothing leaves the browser.
 */
export function ThreadSummary({
  postId,
  title,
  commentCount,
}: {
  postId: string
  title: string
  /** Readable comments the page rendered. */
  commentCount: number
}) {
  const supported = useSyncExternalStore(
    subscribe,
    () => commentCount >= SUMMARY_MIN_COMMENTS && getSummarizerApi() !== undefined,
    () => false,
  )
  const [availability, setAvailability] = useState<Availability | null>(null)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [text, setText] = useState('')
  const [coverage, setCoverage] = useState({ kept: 0, total: 0 })
  const run = useRef<AbortController | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const focusNext = useRef<'heading' | 'button' | null>(null)
  const headingId = useId()
  const open = phase.kind !== 'idle'

  useEffect(() => {
    if (!supported) return
    let live = true
    getSummarizerApi()!
      .availability(OPTIONS)
      .then(
        (result) => live && setAvailability(result),
        () => live && setAvailability('unavailable'),
      )
    return () => {
      live = false
    }
  }, [supported])

  // Also runs when Activity hides the page: a run can't finish there, so a finished
  // summary stays and an unfinished one goes back to the button.
  useLayoutEffect(
    () => () => {
      run.current?.abort()
      setPhase((current) => (current.kind === 'done' ? current : { kind: 'idle' }))
    },
    [],
  )

  // The tapped button and the closed panel leave the page, so focus moves with them. Only
  // a tap asks for it, so showing a page again doesn't steal focus or scroll.
  useEffect(() => {
    const target = focusNext.current === 'heading' ? heading.current : button.current
    if (focusNext.current) target?.focus()
    focusNext.current = null
  }, [open])

  if (!supported || availability === null || availability === 'unavailable') return null

  async function summarize() {
    const controller = new AbortController()
    run.current = controller
    const { signal } = controller
    focusNext.current = 'heading'
    setText('')
    setCoverage({ kept: 0, total: 0 })
    setPhase(
      availability === 'available' ? { kind: 'summarizing' } : { kind: 'downloading', loaded: 0 },
    )

    let summarizer: Summarizer | null = null
    try {
      // Called first, while the tap still counts as user activation: a model download needs it.
      summarizer = await getSummarizerApi()!.create({
        ...OPTIONS,
        sharedContext: SHARED_CONTEXT,
        signal,
        monitor(monitor) {
          monitor.addEventListener('downloadprogress', (event) => {
            if (signal.aborted || event.loaded >= 1) return
            const loaded = Math.floor(event.loaded * 100) / 100
            setPhase((current) =>
              current.kind === 'downloading' && current.loaded === loaded
                ? current
                : { kind: 'downloading', loaded },
            )
          })
        },
      })
      setAvailability('available')
      setPhase({ kind: 'summarizing' })

      const thread = readThread(root.current!, postId)
      const { input, kept } = await fitSummaryInput(
        { title, ...thread },
        summarizer.inputQuota,
        (candidate) => summarizer!.measureInputUsage(candidate, { signal }),
      )
      setCoverage({ kept, total: thread.comments.length })

      for await (const chunk of summarizer.summarizeStreaming(input, { signal })) {
        if (signal.aborted) break
        setText((current) => current + chunk)
      }
      if (!signal.aborted) setPhase({ kind: 'done' })
    } catch (error) {
      if (signal.aborted) return
      datadogLogs.logger.warn('[thread:summary_error]', { reason: String(error) })
      toast({ tone: 'error', message: "Couldn't summarize this thread." })
      // Someone typing a reply below shouldn't lose their caret to a failed run.
      focusNext.current = root.current?.contains(document.activeElement) ? 'button' : null
      setPhase({ kind: 'idle' })
    } finally {
      summarizer?.destroy()
      if (run.current === controller) run.current = null
    }
  }

  function close() {
    focusNext.current = 'button'
    run.current?.abort()
    setPhase({ kind: 'idle' })
  }

  const busy = phase.kind === 'downloading' || phase.kind === 'summarizing'
  const points = parseKeyPoints(text)

  return (
    <div className={styles.root} ref={root}>
      {open ? (
        <section aria-labelledby={headingId} className={styles.panel}>
          <header className={styles.header}>
            <h3 className={styles.title} id={headingId} ref={heading} tabIndex={-1}>
              Summary
            </h3>
            <button
              aria-label="Close summary"
              className={styles.close}
              onClick={close}
              title="Close summary"
              type="button"
            >
              <svg aria-hidden="true" focusable="false" height="16" viewBox="0 0 20 20" width="16">
                <path d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </header>

          {phase.kind === 'downloading' ? (
            <div className={styles.status}>
              {/* Announced once; the progress bar carries the number. */}
              <p role="status">
                Downloading the summary model{' '}
                <span aria-hidden="true">{Math.round(phase.loaded * 100)}%</span>
              </p>
              <progress
                aria-label="Summary model download"
                className={styles.progress}
                max={1}
                value={phase.loaded}
              />
            </div>
          ) : null}

          {/* Busy holds the announcement until every point has arrived. */}
          <div aria-busy={busy} aria-live="polite">
            {points.length > 0 ? (
              <ul className={styles.points}>
                {points.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            ) : phase.kind === 'summarizing' ? (
              <p className={styles.status}>Summarizing…</p>
            ) : null}
          </div>

          {coverage.total > 0 ? (
            <p className={styles.note}>
              {coverage.kept < coverage.total
                ? `Covers ${coverage.kept} of ${plural(coverage.total, 'comment')} on this page, top-level and highest-scored first.`
                : `Covers all ${plural(coverage.total, 'comment')} on this page.`}
            </p>
          ) : null}
          <p className={styles.note}>Made on this device by your browser. It can be wrong.</p>
        </section>
      ) : (
        <>
          <button className={styles.button} onClick={summarize} ref={button} type="button">
            <svg aria-hidden="true" focusable="false" height="16" viewBox="0 0 20 20" width="16">
              <path d="M4 5h12M4 10h12M4 15h7" />
            </svg>
            Summarize
          </button>
          {availability === 'available' ? null : (
            <p className={styles.note}>The first summary downloads a model to this device.</p>
          )}
        </>
      )}
    </div>
  )
}
