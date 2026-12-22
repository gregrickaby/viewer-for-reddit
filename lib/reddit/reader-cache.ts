import 'server-only'

import { AsyncLocalStorage } from 'node:async_hooks'
import { after } from 'next/server'

import { logger } from '@/lib/logger'

import {
  RedditAuthError,
  RedditForbiddenError,
  RedditNotFoundError,
  RedditRateLimitError,
} from './errors'
import { processMap } from './process-map'

/*
 * What Reddit said about one reader, kept for that reader alone: the communities they joined,
 * their custom feeds, their account, and a community's details as they see it. Never a feed,
 * a post, a comment or the inbox.
 *
 * A reader is told apart by the username in their sealed session, which Reddit gave at sign-in
 * and never gives to a second account. Without one, nothing is kept. No token is kept, and no
 * failed read is.
 *
 * A write removes what it changed. A read that was under way at the time finds its slot gone
 * and keeps nothing. Reddit's own answers can trail a write, so a read made within
 * `SETTLE_MS` of one is kept no longer than that.
 */

/** The joined list, custom feeds and the account are answered from here for this long. */
export const LIST_FRESH_MS = 5 * 60_000
/** Up to this age the old list is shown while it is read again. */
export const LIST_STALE_MS = 30 * 60_000
/** A community's details. They say whether the reader joined, moderates or is banned. */
export const ABOUT_MS = 2 * 60_000
/** How long after a write Reddit may still answer as before. */
export const SETTLE_MS = 2 * 60_000
/** Entries kept at once, for every reader together. The least recently used goes first. */
export const MAX_ENTRIES = 2000

interface Saved {
  value: unknown
  startedAt: number
  freshUntil: number
  staleUntil: number
}

interface Slot {
  saved?: Saved
  /** A read that starts before this is kept no longer than this. */
  holdUntil: number
  refreshing: boolean
}

/** By reader and section. A username holds no newline, so no two readers share a key. */
const entries = processMap<Slot>('reader-cache')

const fresh = new AsyncLocalStorage<boolean>()

/** Runs `read` with nothing answered from what is kept: for a check a write depends on. */
export function uncached<T>(read: () => Promise<T>): Promise<T> {
  return fresh.run(true, read)
}

/** The key of a reader, or null when the session names nobody: then nothing is kept. */
export function readerKey(username: string | null | undefined): string | null {
  return username ? username.toLowerCase() : null
}

function keyOf(reader: string, section: string): string {
  return `${reader}\n${section}`
}

/** Puts the slot last, so the Map stays ordered by last use. */
function place(key: string, slot: Slot): Slot {
  entries.delete(key)
  entries.set(key, slot)
  while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!)
  return slot
}

/** Drops these sections of one reader's, after a write that changed them. */
export function forget(username: string | null | undefined, ...sections: string[]): void {
  const reader = readerKey(username)
  if (!reader) return
  for (const section of sections) {
    place(keyOf(reader, section), { holdUntil: Date.now() + SETTLE_MS, refreshing: false })
  }
}

/** A community's section. */
export function communitySection(name: string): string {
  return `about:${name.toLowerCase()}`
}

/** Drops one community's details for one reader: call it after any write that changes them. */
export function forgetCommunity(username: string | null | undefined, name: string): void {
  forget(username, communitySection(name))
}

/** Drops everything of one reader's: at sign-out, sign-in, and when Reddit refuses the token. */
export function forgetReader(username: string | null | undefined): void {
  const reader = readerKey(username)
  if (!reader) return
  const prefix = keyOf(reader, '')
  for (const key of entries.keys()) if (key.startsWith(prefix)) entries.delete(key)
}

/** Whether Reddit turned the reader down, so what was kept is no longer theirs to see. */
function isRefusal(error: unknown): boolean {
  return (
    error instanceof RedditAuthError ||
    error instanceof RedditForbiddenError ||
    error instanceof RedditNotFoundError
  )
}

interface Options<T> {
  freshMs: number
  /** Left out, nothing old is shown. */
  staleMs?: number
  /** Reads Reddit whatever is kept. */
  force?: boolean
  /** Seconds this read must wait for the reader's budget. What is kept is still shown. */
  wait?: () => number
  /** Turns down an answer that isn't this reader's. */
  keep?: (value: T) => boolean
}

async function load<T>(
  key: string,
  slot: Slot,
  read: () => Promise<T>,
  { freshMs, staleMs = freshMs, keep }: Options<T>,
): Promise<T> {
  const startedAt = Date.now()
  try {
    const value = await read()
    // A slot no longer in the Map was dropped by a write or a sign-out while Reddit answered.
    const current = entries.get(key) === slot && startedAt >= (slot.saved?.startedAt ?? 0)
    if (current && (keep?.(value) ?? true)) {
      const until = slot.holdUntil > startedAt ? slot.holdUntil : Infinity
      slot.saved = {
        value,
        startedAt,
        freshUntil: Math.min(startedAt + freshMs, until),
        staleUntil: Math.min(startedAt + staleMs, until),
      }
    }
    return value
  } catch (error) {
    if (isRefusal(error)) delete slot.saved
    throw error
  }
}

/** Reads again once the response is sent. False when this request can't be given more work. */
function refreshAfter(slot: Slot, task: () => Promise<unknown>): boolean {
  if (slot.refreshing) return true
  try {
    after(async () => {
      try {
        await task()
      } catch (error) {
        logger.warn('[reddit:reader-cache] refresh failed', {
          error: error instanceof Error ? error.name : 'unknown',
        })
      } finally {
        slot.refreshing = false
      }
    })
  } catch {
    return false
  }
  slot.refreshing = true
  return true
}

/**
 * `section` of one reader's, from what is kept or from Reddit.
 *
 * @param reader From `readerKey`. Null reads Reddit and keeps nothing.
 * @param read Uses no request API: it may run after the response.
 */
export async function readThrough<T>(
  reader: string | null,
  section: string,
  read: () => Promise<T>,
  options: Options<T>,
): Promise<T> {
  const { force = fresh.getStore() === true, wait = () => 0 } = options
  const waitFirst = () => {
    const seconds = wait()
    if (seconds > 0) throw new RedditRateLimitError(seconds)
  }
  if (!reader) {
    waitFirst()
    return read()
  }

  const key = keyOf(reader, section)
  const slot = place(key, entries.get(key) ?? { holdUntil: 0, refreshing: false })
  const { saved } = slot
  const now = Date.now()
  if (!force && saved && now < saved.staleUntil) {
    if (now < saved.freshUntil || wait() > 0) return saved.value as T
    if (refreshAfter(slot, () => load(key, slot, read, options))) {
      return saved.value as T
    }
  }
  waitFirst()
  return load(key, slot, read, options)
}
