import 'server-only'

import { createHash } from 'node:crypto'

import { RedditRateLimitError } from './errors'
import { processMap, SWEEP_MS, sweepEvery } from './process-map'
import { LIST_STALE_MS, readerKey } from './reader-cache'

/*
 * Reddit reports a request budget on each response (`X-Ratelimit-*`). Whether it counts per
 * app or per user isn't documented clearly, so each signed-in reader's own responses decide
 * only that reader's waiting: that holds either way, since the headers report whatever Reddit
 * counts. Callers name a budget by the access token, and `noteReader` ties each token to the
 * reader in the session, so a refreshed token keeps its budget. A token nobody was named for
 * has its own. A request counts from the moment it is sent. We fail fast instead of burning
 * requests into a 429.
 *
 * When little remains, extras stop first (`EXTRA_RESERVE`), then the sidebar's lists
 * (`LIST_RESERVE`). A page's main content and writes go on to `MIN_REMAINING`.
 */

/** Stop issuing requests when fewer than this many remain in the window. */
export const MIN_REMAINING = 5

/** Avatars, recent posts, sidebar extras, related communities, reply names and the account picture. */
export const EXTRA_RESERVE = 25
/** The sidebar's lists, away from the pages that are about them. */
export const LIST_RESERVE = 15

/** Readers whose budget is remembered at once. */
export const MAX_BUDGETS = 1000

interface Budget {
  remaining: number
  resetAt: number
}

const budgets = processMap<Budget>('budgets')
/** Requests sent and not yet answered, by reader. */
const pending = processMap<number>('pending-requests')

/** Which reader each access token is, by the token's hash, until it goes unused. */
const readers = processMap<{ reader: string; dropAt: number }>('token-readers')

function sweepBudgets(now: number): void {
  for (const [key, { resetAt }] of budgets) if (resetAt <= now) budgets.delete(key)
}

function sweepReaders(now: number): void {
  for (const [hash, { dropAt }] of readers) if (dropAt <= now) readers.delete(hash)
}

function hashOf(token: string): string {
  return createHash('sha256').update(token).digest('base64url')
}

/** Ties an access token to the reader the session names, for budgets. */
export function noteReader(token: string, username: string): void {
  const reader = readerKey(username)
  if (!reader) return
  const hash = hashOf(token)
  // A budget counted before the token had a name follows it.
  const counted = budgets.get(token)
  if (counted) {
    budgets.delete(token)
    budgets.set(reader, counted)
  }
  readers.delete(hash)
  readers.set(hash, { reader, dropAt: Date.now() + LIST_STALE_MS - SWEEP_MS })
  sweepEvery('token-readers', sweepReaders)
  while (readers.size > MAX_BUDGETS) readers.delete(readers.keys().next().value!)
}

/** The reader a token was noted for. */
export function readerOf(token: string): string | undefined {
  return readers.get(hashOf(token))?.reader
}

/** What a token's budget is kept under. */
function keyOf(token: string): string {
  return readerOf(token) ?? token
}

function remember(key: string, budget: Budget, now: number): void {
  for (const [other, { resetAt }] of budgets) if (resetAt <= now) budgets.delete(other)
  // Re-inserted, so the Map stays ordered by last response and the oldest goes first.
  budgets.delete(key)
  budgets.set(key, budget)
  sweepEvery('budgets', sweepBudgets)
  while (budgets.size > MAX_BUDGETS) budgets.delete(budgets.keys().next().value!)
}

/** Record `X-Ratelimit-Remaining` / `X-Ratelimit-Reset` (seconds until reset). */
export function recordRateLimit(token: string, headers: Headers, now = Date.now()): void {
  const remaining = Number.parseFloat(headers.get('x-ratelimit-remaining') ?? '')
  const reset = Number.parseFloat(headers.get('x-ratelimit-reset') ?? '')
  if (Number.isFinite(remaining) && Number.isFinite(reset)) {
    remember(keyOf(token), { remaining, resetAt: now + reset * 1000 }, now)
  }
}

/** Records a 429: nothing is left for `seconds`, whatever its headers said. */
export function recordRefusal(token: string, seconds: number, now = Date.now()): void {
  remember(keyOf(token), { remaining: 0, resetAt: now + seconds * 1000 }, now)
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
  const key = keyOf(token)
  const budget = budgets.get(key)
  if (!budget || budget.resetAt <= now) return 0
  if (budget.remaining - (pending.get(key) ?? 0) >= reserve) return 0
  return Math.ceil((budget.resetAt - now) / 1000)
}

/** Counts a request as it is sent. Call what it returns once Reddit has answered, or hasn't. */
export function countRequest(token: string): () => void {
  const key = keyOf(token)
  pending.set(key, (pending.get(key) ?? 0) + 1)
  return () => {
    const left = (pending.get(key) ?? 1) - 1
    if (left > 0) pending.set(key, left)
    else pending.delete(key)
  }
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
export function readerAllowance(name: string, limit: number, reserve: number) {
  const reads = processMap<number[]>(`allowance:${name}`)
  const sweep = (now: number) => {
    for (const [username, times] of reads) {
      if (times.every((at) => now - at >= READER_WINDOW_MS)) reads.delete(username)
    }
  }
  return {
    /** Counts one Reddit read against the reader's allowance, or throws if it is spent. */
    spend({ username, accessToken }: Reader, now = Date.now()): void {
      const wait = secondsUntilAllowed(accessToken, now, reserve)
      if (wait > 0) throw new RedditRateLimitError(wait)

      const recent = (reads.get(username) ?? []).filter((at) => now - at < READER_WINDOW_MS)
      if (recent.length >= limit) {
        throw new RedditRateLimitError(Math.ceil((recent[0]! + READER_WINDOW_MS - now) / 1000))
      }
      recent.push(now)
      // Re-inserted, so the Map stays ordered by last read and the oldest reader goes first.
      reads.delete(username)
      reads.set(username, recent)
      sweepEvery(`allowance:${name}`, sweep)
      while (reads.size > MAX_READERS) reads.delete(reads.keys().next().value!)
    },
    /** Test hook. */
    clear(): void {
      reads.clear()
    },
  }
}

/** The search box's suggestions: typing asks more often than hovering, with the hover cards' reserve. */
export const suggestionAllowance = readerAllowance('suggestions', 20, 25)

/** Test hook. */
export function resetRateLimit(): void {
  budgets.clear()
  pending.clear()
  readers.clear()
}
