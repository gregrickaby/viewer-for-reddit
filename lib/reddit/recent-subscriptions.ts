import 'server-only'

import type { SubredditView } from '@/lib/view-models'

import { processMap, sweepEvery } from './process-map'
import { readerKey, SETTLE_MS } from './reader-cache'

/*
 * Reddit's list of subscriptions can trail a join or a leave, and the page is read again right
 * after the write. What Reddit has just accepted is kept for a short while and laid over the list.
 * Callers name a reader by `ownerKey`, as in the reader cache. Nothing read
 * within this while of a change is kept past it (`SETTLE_MS`).
 */

/** How long an accepted change is laid over Reddit's list. */
export const RECENT_MS = SETTLE_MS

/** Readers whose changes are remembered at once. */
export const MAX_READERS = 1000

interface Change {
  /** A subreddit name, or `u_name` for a person. */
  name: string
  subscribed: boolean
  until: number
}

/** By reader, then by lower-cased name. */
const changes = processMap<Map<string, Change>>('recent-subscriptions')

function sweep(now: number): void {
  for (const [reader, own] of changes) {
    for (const [name, { until }] of own) if (until <= now) own.delete(name)
    if (own.size === 0) changes.delete(reader)
  }
}

/** Records a join, leave, follow or unfollow that Reddit accepted. */
export function recordSubscription(owner: string, name: string, subscribed: boolean): void {
  const reader = readerKey(owner)
  if (!reader) return
  const own = changes.get(reader) ?? new Map<string, Change>()
  own.set(name.toLowerCase(), { name, subscribed, until: Date.now() + RECENT_MS })
  // Re-inserted, so the Map stays ordered by last change and the oldest goes first.
  changes.delete(reader)
  changes.set(reader, own)
  sweepEvery('recent-subscriptions', sweep)
  while (changes.size > MAX_READERS) changes.delete(changes.keys().next().value!)
}

/** Drops what is remembered of one community, under every token of the reader. `owner` is one's `ownerKey`. */
export function dropSubscription(owner: string, name: string): void {
  const reader = readerKey(owner)?.split('\n')[0]
  if (!reader) return
  for (const [key, own] of changes) {
    if (key.split('\n')[0] === reader) own.delete(name.toLowerCase())
  }
}

/** Gives a reader's recent changes to their refreshed token too. Both names are `ownerKey`s. */
export function carrySubscriptions(from: string, to: string): void {
  const old = changes.get(readerKey(from) ?? '')
  const reader = readerKey(to)
  if (!old || !reader) return
  // Copied, since another request may still be using the old token.
  changes.set(reader, new Map([...old, ...(changes.get(reader) ?? [])]))
  while (changes.size > MAX_READERS) changes.delete(changes.keys().next().value!)
}

/** A row for a subscription Reddit hasn't listed yet: a name and a link, with no picture. */
function unlisted(srName: string): SubredditView {
  const isUser = srName.startsWith('u_')
  const name = isUser ? srName.slice(2) : srName
  return {
    name,
    fullname: `t5_${srName.toLowerCase()}`,
    title: '',
    href: isUser ? `/user/${name}` : `/r/${name}`,
    kind: isUser ? 'user' : 'community',
    description: null,
    subscribers: null,
    icon: null,
    banner: null,
    color: null,
    nsfw: false,
    quarantined: false,
    subscribed: true,
    favorited: false,
    type: isUser ? 'user' : 'public',
    moderated: false,
    createdUtc: 0,
  }
}

/** `listed` with the reader's recent changes applied. Unsorted. */
export function withRecentSubscriptions(owner: string, listed: SubredditView[]): SubredditView[] {
  const own = changes.get(readerKey(owner) ?? '')
  if (!own) return listed
  const now = Date.now()
  for (const [key, change] of own) if (change.until <= now) own.delete(key)

  const missing = new Map(own)
  const kept = listed.filter((entry) => {
    const key = `${entry.kind === 'user' ? 'u_' : ''}${entry.name}`.toLowerCase()
    missing.delete(key)
    return own.get(key)?.subscribed !== false
  })
  const added = [...missing.values()].filter((change) => change.subscribed)
  return [...kept, ...added.map((change) => unlisted(change.name))]
}
