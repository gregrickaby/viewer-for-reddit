import 'server-only'

import { RedditRateLimitError } from './errors'

/*
 * Reddit reports a request budget on each response (`X-Ratelimit-*`). Whether it counts per
 * app or per user isn't documented clearly, so each signed-in reader's own responses decide
 * only that reader's waiting: that holds either way, since the headers report whatever Reddit
 * counts. A reader is told apart by their access token. We fail fast instead of burning
 * requests into a 429.
 */

/** Stop issuing requests when fewer than this many remain in the window. */
export const MIN_REMAINING = 5

/** Readers whose budget is remembered at once. */
export const MAX_BUDGETS = 1000

interface Budget {
  remaining: number
  resetAt: number
}

const budgets = new Map<string, Budget>()

function remember(token: string, budget: Budget, now: number): void {
  for (const [key, { resetAt }] of budgets) if (resetAt <= now) budgets.delete(key)
  // Re-inserted, so the Map stays ordered by last response and the oldest goes first.
  budgets.delete(token)
  budgets.set(token, budget)
  while (budgets.size > MAX_BUDGETS) budgets.delete(budgets.keys().next().value!)
}

/** Record `X-Ratelimit-Remaining` / `X-Ratelimit-Reset` (seconds until reset). */
export function recordRateLimit(token: string, headers: Headers, now = Date.now()): void {
  const remaining = Number.parseFloat(headers.get('x-ratelimit-remaining') ?? '')
  const reset = Number.parseFloat(headers.get('x-ratelimit-reset') ?? '')
  if (Number.isFinite(remaining) && Number.isFinite(reset)) {
    remember(token, { remaining, resetAt: now + reset * 1000 }, now)
  }
}

/** Records a 429: nothing is left for `seconds`, whatever its headers said. */
export function recordRefusal(token: string, seconds: number, now = Date.now()): void {
  remember(token, { remaining: 0, resetAt: now + seconds * 1000 }, now)
}

/**
 * Seconds to wait before the reader's next request, or 0 if they are clear to send.
 * Optional reads pass a larger `reserve`, so they stop first and leave the rest to page loads.
 */
export function secondsUntilAllowed(
  token: string,
  now = Date.now(),
  reserve = MIN_REMAINING,
): number {
  const budget = budgets.get(token)
  if (!budget || budget.remaining >= reserve || budget.resetAt <= now) return 0
  return Math.ceil((budget.resetAt - now) / 1000)
}

const READER_WINDOW_MS = 60_000
const MAX_READERS = 1000

interface Reader {
  username: string
  accessToken: string
}

/**
 * A limit on one kind of optional read. Each reader gets `limit` a minute, and stops while
 * fewer than `reserve` requests remain in their window, leaving those to page loads.
 */
export function readerAllowance(limit: number, reserve: number) {
  const readers = new Map<string, number[]>()
  return {
    /** Counts one Reddit read against the reader's allowance, or throws if it is spent. */
    spend({ username, accessToken }: Reader, now = Date.now()): void {
      const wait = secondsUntilAllowed(accessToken, now, reserve)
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
  budgets.clear()
}
