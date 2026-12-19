import type { FeedSource } from '@/lib/reddit/reads'

/** `r/popular` and `r/all` are feeds, not communities: they have no about page. */
const PSEUDO_SUBREDDITS = new Set(['popular', 'all'])

export function isPseudoSubreddit(name: string): boolean {
  return PSEUDO_SUBREDDITS.has(name.toLowerCase())
}

/**
 * Whether a feed is drawn as the Home feed: its sort and View menus, cards and states. Home,
 * Popular, All and every multi are; a real community, or several joined with `+`, is not.
 * The first page and each page after it both ask, so they can't disagree.
 */
export function usesListingFeed(source: FeedSource): boolean {
  if (source.type === 'subreddit') return isPseudoSubreddit(source.name)
  return true
}
