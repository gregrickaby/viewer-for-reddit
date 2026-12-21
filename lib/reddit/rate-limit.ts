import 'server-only'

import { RedditRateLimitError } from './errors'

/*
 * Reddit allows ~100 requests/minute per OAuth client, shared by every user of
 * this app. We track the budget Reddit reports on each
 * response and fail fast instead of burning requests into a 429.
 */

/** Stop issuing requests when fewer than this many remain in the window. */
export const MIN_REMAINING = 5

interface Budget {
  remaining: number
  resetAt: number
}

let budget: Budget | null = null

/** Record `X-Ratelimit-Remaining` / `X-Ratelimit-Reset` (seconds until reset). */
export function recordRateLimit(headers: Headers, now = Date.now()): void {
  const remaining = Number.parseFloat(headers.get('x-ratelimit-remaining') ?? '')
  const reset = Number.parseFloat(headers.get('x-ratelimit-reset') ?? '')
  if (Number.isFinite(remaining) && Number.isFinite(reset)) {
    budget = { remaining, resetAt: now + reset * 1000 }
  }
}

/**
 * Seconds to wait before the next request, or 0 if we're clear to send.
 * Optional reads pass a larger `reserve`, so they stop first and leave the rest to page loads.
 */
export function secondsUntilAllowed(now = Date.now(), reserve = MIN_REMAINING): number {
  if (!budget || budget.remaining >= reserve || budget.resetAt <= now) return 0
  return Math.ceil((budget.resetAt - now) / 1000)
}

const READER_WINDOW_MS = 60_000
const MAX_READERS = 1000

/**
 * A limit on one kind of optional read. Each reader gets `limit` a minute, and they all stop
 * while fewer than `reserve` requests remain in Reddit's window, leaving those to page loads.
 */
export function readerAllowance(limit: number, reserve: number) {
  const readers = new Map<string, number[]>()
  return {
    /** Counts one Reddit read against the reader's allowance, or throws if it is spent. */
    spend(username: string, now = Date.now()): void {
      const wait = secondsUntilAllowed(now, reserve)
      if (wait > 0) throw new RedditRateLimitError(wait)

      const recent = (readers.get(username) ?? []).filter((at) => now - at < READER_WINDOW_MS)
      if (recent.length >= limit) {
        throw new RedditRateLimitError(Math.ceil((recent[0]! + READER_WINDOW_MS - now) / 1000))
      }
      recent.push(now)
      // Re-inserted, so the Map stays ordered by last read and the oldest reader goes first.
      readers.delete(username)
      readers.set(username, recent)
      while (readers.size > MAX_READERS) readers.delete(readers.keys().next().value!)
    },
    /** Test hook. */
    clear(): void {
      readers.clear()
    },
  }
}

/** The search box's suggestions: typing asks more often than hovering, with the hover cards' reserve. */
export const suggestionAllowance = readerAllowance(20, 25)

/** Test hook. */
export function resetRateLimit(): void {
  budget = null
}
