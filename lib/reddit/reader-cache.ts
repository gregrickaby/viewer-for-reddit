import 'server-only'

import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import { after } from 'next/server'

import { logger } from '@/lib/logger'

import {
  RedditAuthError,
  RedditForbiddenError,
  RedditNotFoundError,
  RedditRateLimitError,
} from './errors'
import { processMap, SWEEP_MS, sweepEvery } from './process-map'

/*
 * What Reddit said about one reader, kept for that reader alone: the communities they joined,
 * their custom feeds, their account, and a community's details as they see it. Never a feed,
 * a post, a comment or the inbox.
 *
 * What is kept is filed under the username in the sealed session and a hash of the access
 * token that read it, and answers only a request that uses that token. A refreshed token
 * starts empty. Without a username, nothing is kept. No token is kept, and no failed read is.
 *
 * Nothing stays longer than `LIST_STALE_MS`, asked for again or not.
 *
 * A write removes what it changed, for every token of that username. A read that was under way at the time finds its slot gone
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
/** Held after a join or leave whose outcome isn't known, such as one that timed out. */
export const UNSURE_JOIN = 'unsure-join'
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
  /** On a hold's slot: a read that starts before this is kept no longer than this. */
  holdUntil: number
  refreshing: boolean
  /** Reads of Reddit under way, which keep the slot in place. */
  reading?: number
  /** The first sweep from this time on removes the slot. */
  dropAt: number
}

/**
 * By username, token hash and section, a line each: none holds a newline, so no two share a
 * key. A write's hold has an empty hash, which no token has.
 */
const entries = processMap<Slot>('reader-cache')

const fresh = new AsyncLocalStorage<boolean>()

/** Runs `read` with nothing answered from what is kept: for a check a write depends on, or a pull. */
export function uncached<T>(read: () => Promise<T>): Promise<T> {
  return fresh.run(true, read)
}

/** The username as keys hold it, or null when the session names nobody: then nothing is kept. */
export function readerKey(username: string | null | undefined): string | null {
  return username ? username.toLowerCase() : null
}

export function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** What one token of a reader's reads is kept under, or null when the session names nobody. */
export function ownerKey(username: string | null | undefined, token: string): string | null {
  const name = readerKey(username)
  return name ? `${name}\n${tokenHash(token)}` : null
}

function keyOf(owner: string, section: string): string {
  return `${owner}\n${section}`
}

function holdKey(name: string, section: string): string {
  return `${name}\n\n${section}`
}

function sweep(now: number): void {
  for (const [key, slot] of entries) {
    if (slot.dropAt > now) continue
    // Only what was kept goes while a read is under way, so the read can still keep its answer.
    if (slot.reading) delete slot.saved
    else entries.delete(key)
  }
}

/** Puts the slot last, so the Map stays ordered by last use. */
function place(key: string, slot: Slot): Slot {
  entries.delete(key)
  entries.set(key, slot)
  sweepEvery('reader-cache', sweep)
  while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value!)
  return slot
}

/** Drops these sections of one reader's, after a write that changed them. */
export function forget(username: string | null | undefined, ...sections: string[]): void {
  const name = readerKey(username)
  if (!name) return
  for (const section of sections) {
    for (const key of entries.keys()) {
      if (key.startsWith(`${name}\n`) && key.endsWith(`\n${section}`)) entries.delete(key)
    }
    const holdUntil = Date.now() + SETTLE_MS
    place(holdKey(name, section), { holdUntil, refreshing: false, dropAt: holdUntil })
  }
}

/** Whether a write to this section is recent enough that Reddit may still answer as before. */
export function isSettling(username: string | null | undefined, section: string): boolean {
  const name = readerKey(username)
  return name !== null && (entries.get(holdKey(name, section))?.holdUntil ?? 0) > Date.now()
}

/** A community's section. */
export function communitySection(name: string): string {
  return `about:${name.toLowerCase()}`
}

/**
 * Runs a write, then drops the sections it may have changed, whether or not it succeeded. One
 * the rate limit stopped changed nothing, and what is kept is all there is to show until the wait ends.
 */
export async function forgetAfter<T>(
  username: string | null | undefined,
  sections: string[],
  write: () => Promise<T>,
): Promise<T> {
  let limited = false
  try {
    return await write()
  } catch (error) {
    limited = error instanceof RedditRateLimitError
    throw error
  } finally {
    if (!limited) forget(username, ...sections)
  }
}

/** Drops everything of one reader's: at sign-out, sign-in, and when Reddit refuses the token. */
export function forgetReader(username: string | null | undefined): void {
  const name = readerKey(username)
  if (!name) return
  const prefix = `${name}\n`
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
  // Taken now: a sweep may remove the hold before Reddit answers. A later write drops the slot.
  const parts = key.split('\n')
  const hold = entries.get(holdKey(parts[0]!, parts.at(-1)!))?.holdUntil ?? 0
  slot.reading = (slot.reading ?? 0) + 1
  try {
    const value = await read()
    // A slot no longer in the Map was dropped by a write or a sign-out while Reddit answered.
    const current = entries.get(key) === slot && startedAt >= (slot.saved?.startedAt ?? 0)
    if (current && (keep?.(value) ?? true)) {
      const until = hold > startedAt ? hold : Infinity
      slot.saved = {
        value,
        startedAt,
        freshUntil: Math.min(startedAt + freshMs, until),
        staleUntil: Math.min(startedAt + staleMs, until),
      }
      // A sweep early, so the oldest list is gone by the time it may no longer be kept.
      slot.dropAt = Math.min(slot.saved.staleUntil, startedAt + LIST_STALE_MS - SWEEP_MS)
    }
    return value
  } catch (error) {
    if (isRefusal(error)) delete slot.saved
    throw error
  } finally {
    slot.reading -= 1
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
 * @param owner From `ownerKey`. Null reads Reddit and keeps nothing.
 * @param read Uses no request API: it may run after the response.
 */
export async function readThrough<T>(
  owner: string | null,
  section: string,
  read: () => Promise<T>,
  options: Options<T>,
): Promise<T> {
  const { force = fresh.getStore() === true, wait = () => 0 } = options
  const waitFirst = () => {
    const seconds = wait()
    if (seconds > 0) throw new RedditRateLimitError(seconds)
  }
  if (!owner) {
    waitFirst()
    return read()
  }

  const key = keyOf(owner, section)
  const slot = place(
    key,
    entries.get(key) ?? { holdUntil: 0, refreshing: false, dropAt: Date.now() + SETTLE_MS },
  )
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
