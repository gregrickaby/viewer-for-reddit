import type { FeedSource } from '@/lib/reddit/reads'

/** `r/popular` and `r/all` are feeds, not communities: they have no about page. */
const PSEUDO_SUBREDDITS = new Set(['popular', 'all'])

export function isPseudoSubreddit(name: string): boolean {
  return PSEUDO_SUBREDDITS.has(name.toLowerCase())
}

/**
 * Whether a feed is drawn as the Home feed: its sort and View menus, cards and states. Home,
 * Popular, All, every multi and every single community are; several communities joined with
 * `+` are not. The first page and each page after it both ask, so they can't disagree.
 */
export function usesListingFeed(source: FeedSource): boolean {
  return source.type !== 'subreddit' || !source.name.includes('+')
}

/**
 * Whether a feed is one community's own page, where the community is already known: its cards
 * name the author, and nothing asks Reddit for each post's community. The first page and each
 * page after it both ask, so they can't disagree.
 */
export function isCommunityFeed(source: FeedSource): boolean {
  return usesListingFeed(source) && source.type === 'subreddit' && !isPseudoSubreddit(source.name)
}
