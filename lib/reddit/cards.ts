import 'server-only'

import { previewText } from '@/components/feed/preview-text'
import type { SubredditView, UserView } from '@/lib/view-models'

import { mapSubreddit } from './mappers/community'
import { getProfile } from './people'
import { readerAllowance } from './rate-limit'
import { requireReader } from './reader'
import { uncached } from './reader-cache'
import { readSubreddit } from './reads'

/*
 * Hover cards: a short preview of a subreddit or a user. Reddit's budget is limited, so cards
 * are optional reads with three limits:
 *
 * - A card is kept for `CARD_TTL_MS` and shared by every reader. It was fetched with one
 *   reader's token, so it holds public fields only, and only subreddits anyone may read.
 * - One reader loads at most `READER_LIMIT` cards from Reddit a minute.
 * - A reader's cards stop while fewer than `CARD_RESERVE` of their requests remain.
 */

export type HoverCardKind = 'subreddit' | 'user'

export type HoverCardData =
  | {
      kind: 'subreddit'
      subreddit: Pick<SubredditView, 'name' | 'title' | 'subscribers' | 'icon' | 'nsfw'> & {
        /** Plain text, so the card holds no links and reads as the link's description. */
        description: string | null
      }
    }
  | { kind: 'user'; user: Pick<UserView, 'name' | 'icon' | 'karma' | 'createdUtc' | 'nsfw'> }
  | { kind: 'suspended'; name: string }

const CARD_TTL_MS = 6 * 60 * 60 * 1000
const CARD_MAX = 1000
/** Reddit reads per reader per minute. */
export const READER_LIMIT = 10
const CARD_RESERVE = 25

const cards = new Map<string, { at: number; card: HoverCardData }>()
const allowance = readerAllowance('cards', READER_LIMIT, CARD_RESERVE)

/** Test hook. */
export function clearHoverCards(): void {
  cards.clear()
  allowance.clear()
}

function cached(key: string, now: number): HoverCardData | null {
  const entry = cards.get(key)
  if (!entry) return null
  if (now - entry.at < CARD_TTL_MS) return entry.card
  cards.delete(key)
  return null
}

function remember(key: string, card: HoverCardData, now: number): void {
  // Oldest first: a Map iterates in insertion order.
  while (cards.size >= CARD_MAX) cards.delete(cards.keys().next().value!)
  cards.set(key, { at: now, card })
}

async function readCard(
  kind: HoverCardKind,
  name: string,
): Promise<{ card: HoverCardData; shareable: boolean }> {
  if (kind === 'subreddit') {
    // A card is shared by every reader, so it is made from what Reddit says now.
    const raw = await uncached(() => readSubreddit(name))
    const { title, subscribers, icon, nsfw, description: html } = mapSubreddit(raw)
    // From the HTML, as the search rows are: the plain field is markdown.
    const description = previewText(html) ?? null
    const readableByAnyone =
      (raw.subreddit_type === 'public' || raw.subreddit_type === 'restricted') &&
      raw.quarantine !== true
    return {
      card: {
        kind: 'subreddit',
        subreddit: { name: raw.display_name, title, description, subscribers, icon, nsfw },
      },
      shareable: readableByAnyone,
    }
  }
  const profile = await getProfile(name)
  if (profile.kind === 'suspended') {
    return { card: { kind: 'suspended', name: profile.name }, shareable: true }
  }
  const { icon, karma, createdUtc, nsfw } = profile.user
  return {
    card: { kind: 'user', user: { name: profile.user.name, icon, karma, createdUtc, nsfw } },
    shareable: true,
  }
}

/** A card for a subreddit or user. Callers validate `name` with `lib/reddit/names.ts` first. */
export async function getHoverCard(
  kind: HoverCardKind,
  name: string,
  now = Date.now(),
): Promise<HoverCardData> {
  const auth = await requireReader()
  const key = `${kind}:${name.toLowerCase()}`
  const hit = cached(key, now)
  if (hit) return hit

  allowance.spend(auth, now)
  const { card, shareable } = await readCard(kind, name)
  if (shareable) remember(key, card, now)
  return card
}
