import 'server-only'

import type { SubredditView } from '@/lib/view-models'

import { processMap } from './process-map'
import { readerKey, SETTLE_MS } from './reader-cache'

/*
 * Reddit's list of subscriptions can trail a join or a leave, and the page is read again right
 * after the write. What Reddit has just accepted is kept for a short while and laid over the list.
 * A reader is told apart by the username in their session, as in the reader cache. Nothing read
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

/** Records a join, leave, follow or unfollow that Reddit accepted. */
export function recordSubscription(username: string, name: string, subscribed: boolean): void {
  const reader = readerKey(username)
  if (!reader) return
  const own = changes.get(reader) ?? new Map<string, Change>()
  own.set(name.toLowerCase(), { name, subscribed, until: Date.now() + RECENT_MS })
  // Re-inserted, so the Map stays ordered by last change and the oldest goes first.
  changes.delete(reader)
  changes.set(reader, own)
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
export function withRecentSubscriptions(
  username: string,
  listed: SubredditView[],
): SubredditView[] {
  const own = changes.get(readerKey(username) ?? '')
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
