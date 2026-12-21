import type { FeedSource } from '@/lib/reddit/reads'

/** `r/popular` and `r/all` are feeds, not communities: they have no about page. */
const PSEUDO_SUBREDDITS = new Set(['popular', 'all'])

export function isPseudoSubreddit(name: string): boolean {
  return PSEUDO_SUBREDDITS.has(name.toLowerCase())
}

/**
 * Whether a feed is one community's own page (not several joined with `+`), where the community is already known: its cards
 * name the author, and nothing asks Reddit for each post's community. The first page and each
 * page after it both ask, so they can't disagree.
 */
export function isCommunityFeed(source: FeedSource): boolean {
  return (
    source.type === 'subreddit' && !source.name.includes('+') && !isPseudoSubreddit(source.name)
  )
}
