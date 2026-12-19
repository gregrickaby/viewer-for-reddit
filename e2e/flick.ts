/**
 * The scripted flick behind `npx tsx e2e/feed-scroll.ts frames`, shared by Playwright and
 * the Safari-on-iPhone driver (`e2e/safari-device.ts`).
 *
 * `flick` runs in the page. It scrolls the document from the top at a steady speed, the
 * distance tied to elapsed time like a real fling, until the feed holds `target` posts and
 * the bottom is on screen, and records every `requestAnimationFrame` interval. Scrolling
 * from script runs on the main thread, so this scores the page's own rendering work per
 * frame, not the compositor's momentum scroll. Where the browser has long animation frames
 * (Chromium), it also records them with their script attribution.
 */

/** The Home feed's posts, whichever page appended them: each card sits in a host `div`. */
export const POSTS = 'ol[role="list"] > li:has(> div > article[aria-labelledby])'

export interface FlickOptions {
  selector: string
  target: number
  /** Pixels per millisecond: 7.2 is 120px a frame at 60Hz, a fast flick on a phone. */
  speed: number
  timeout: number
}

/** A 200-post flick: 6 appended pages after the first, as `MOCK_FEED_COPIES=6` allows. */
export const FLICK: FlickOptions = { selector: POSTS, target: 200, speed: 7.2, timeout: 60_000 }

export interface LongFrame {
  duration: number
  blocking: number
  styleAndLayout: number
  scripts: Array<{ source: string; duration: number; forced: number }>
}

export interface FlickRecord {
  intervals: number[]
  posts: number
  /** The document's height at the end, in CSS pixels. */
  height: number
  /** Frames spent at the bottom, waiting for the next page. */
  pinned: number
  timedOut: boolean
  longFrames: LongFrame[] | null
}

/** Script attribution in a long animation frame (Chromium only, so not in the DOM types). */
interface LoafScript {
  sourceURL: string
  sourceFunctionName: string
  invoker: string
  duration: number
  forcedStyleAndLayoutDuration: number
}

interface Loaf extends PerformanceEntry {
  blockingDuration: number
  styleAndLayoutStart: number
  scripts: LoafScript[]
}

/** Runs in the page; keep it self-contained. Types are erased, so they can live outside. */
export function flick({ selector, target, speed, timeout }: FlickOptions): Promise<FlickRecord> {
  const supported = PerformanceObserver.supportedEntryTypes ?? []
  const longFrames: LongFrame[] | null = supported.includes('long-animation-frame') ? [] : null
  const observer = longFrames
    ? new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Loaf[]) {
          const end = entry.startTime + entry.duration
          longFrames.push({
            duration: entry.duration,
            blocking: entry.blockingDuration,
            styleAndLayout: entry.styleAndLayoutStart ? end - entry.styleAndLayoutStart : 0,
            scripts: entry.scripts.map((script) => ({
              source: `${script.sourceFunctionName || script.invoker} ${script.sourceURL.replace(/^.*\/_next\//, '')}`,
              duration: script.duration,
              forced: script.forcedStyleAndLayoutDuration,
            })),
          })
        }
      })
    : null
  observer?.observe({ type: 'long-animation-frame' })

  window.scrollTo(0, 0)
  return new Promise((resolve) => {
    const intervals: number[] = []
    let pinned = 0
    let start = 0
    let last = 0
    const step = (now: number) => {
      if (start === 0) {
        start = last = now
        requestAnimationFrame(step)
        return
      }
      intervals.push(now - last)
      window.scrollBy(0, Math.round((now - last) * speed))
      last = now
      const root = document.documentElement
      const atBottom = window.scrollY + window.innerHeight >= root.scrollHeight - 2
      const posts = document.querySelectorAll(selector).length
      if (atBottom && posts < target) pinned++
      const timedOut = now - start > timeout
      if ((atBottom && posts >= target) || timedOut) {
        // Let the observer deliver the last long frames before reporting.
        setTimeout(() => {
          observer?.disconnect()
          resolve({ intervals, posts, height: root.scrollHeight, pinned, timedOut, longFrames })
        }, 200)
        return
      }
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}

export interface FrameStats {
  posts: number
  height: number
  frames: number
  /** The median frame interval: the rate the page actually renders at. */
  p50: number
  p95: number
  p99: number
  max: number
  /** Frames the page missed: each interval counts as round(interval / p50) - 1. */
  dropped: number
  droppedPct: number
  over50ms: number
  pinned: number
  seconds: number
  longFrames?: number
  blockingMs?: number
}

const round = (value: number) => Math.round(value * 10) / 10

export function frameStats(record: FlickRecord): FrameStats {
  const sorted = [...record.intervals].sort((a, b) => a - b)
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0
  const refresh = at(0.5)
  const dropped = sorted.reduce(
    (sum, interval) => sum + Math.max(0, Math.round(interval / refresh) - 1),
    0,
  )
  const total = sorted.reduce((sum, interval) => sum + interval, 0)
  const stats: FrameStats = {
    posts: record.posts,
    height: record.height,
    frames: sorted.length,
    p50: round(refresh),
    p95: round(at(0.95)),
    p99: round(at(0.99)),
    max: round(sorted.at(-1) ?? 0),
    dropped,
    droppedPct: round((dropped / (sorted.length + dropped)) * 100),
    over50ms: sorted.filter((interval) => interval > 50).length,
    pinned: record.pinned,
    seconds: round(total / 1000),
  }
  if (record.longFrames) {
    stats.longFrames = record.longFrames.length
    stats.blockingMs = Math.round(record.longFrames.reduce((sum, frame) => sum + frame.blocking, 0))
  }
  return stats
}

/** Script time inside long frames, by source, largest first. */
export function topScripts(records: FlickRecord[], count = 8): string[] {
  const totals = new Map<string, { duration: number; forced: number }>()
  for (const frame of records.flatMap((record) => record.longFrames ?? [])) {
    for (const script of frame.scripts) {
      const total = totals.get(script.source) ?? { duration: 0, forced: 0 }
      total.duration += script.duration
      total.forced += script.forced
      totals.set(script.source, total)
    }
  }
  return [...totals.entries()]
    .sort(([, a], [, b]) => b.duration - a.duration)
    .slice(0, count)
    .map(
      ([source, { duration, forced }]) =>
        `${Math.round(duration)}ms (forced layout ${Math.round(forced)}ms) ${source}`,
    )
}
