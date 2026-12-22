import type { FeedSource } from '@/lib/reddit/reads'
import type { FeedSort, ProfileTab, SavedType, SearchTab, TimeRange } from '@/lib/url-state'

/*
 * What the infinite-scroll island asks the server for: one more page of a feed,
 * after the cursor it already has. Types only, so the island can import it.
 */

/** A post feed, or one of the mixed and community lists that page the same way. */
export type MoreSource =
  | FeedSource
  | { type: 'saved'; filter: SavedType }
  | { type: 'user'; name: string; tab: ProfileTab }
  | { type: 'search'; q: string; tab: SearchTab; community?: string }

export interface MoreFeedRequest {
  source: MoreSource
  sort: FeedSort
  t: TimeRange
  after: string
  /** Items already shown, Reddit's numbering hint. */
  count: number
  /** Fullnames already on screen, so a listing that shifted doesn't show one twice. */
  shown?: string[]
}

/** The most fullnames sent along: eight pages, with room for pinned posts. */
export const MAX_SHOWN = 250

/** How a page's items are drawn: post cards, mixed posts and comments, or community rows. */
export function listKind(source: MoreSource): 'posts' | 'items' | 'rows' {
  if (source.type === 'saved' || source.type === 'user') return 'items'
  if (source.type === 'search')
    return source.tab === 'communities' || source.tab === 'people' ? 'rows' : 'items'
  return 'posts'
}
