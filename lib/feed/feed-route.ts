import 'server-only'

import { isMultiName, isUsername, joinedSubreddits } from '@/lib/reddit/names'
import type { FeedSource } from '@/lib/reddit/reads'
import { FLAIR_SORTS, HOME_SORTS, LISTING_SORTS, type FeedSort } from '@/lib/url-state'

/**
 * The page a feed is on and the sorts it offers, or null when a name in `source` isn't one. A
 * request from the browser names only the feed: the address its links start with is built here.
 * `mine` is the short address of the reader's own custom feed.
 */
export function feedRoute(
  source: FeedSource,
  mine = false,
): { base: string; sorts: readonly FeedSort[] } | null {
  switch (source.type) {
    case 'home':
      return { base: '/home', sorts: HOME_SORTS }
    case 'subreddit': {
      const names = joinedSubreddits(source.name)
      const sorts = source.flair === undefined ? LISTING_SORTS : FLAIR_SORTS
      return names && { base: `/r/${names.join('+')}`, sorts }
    }
    case 'multi': {
      const { owner, name } = source
      if (!isUsername(owner) || !isMultiName(name)) return null
      return { base: mine ? `/m/${name}` : `/user/${owner}/m/${name}`, sorts: LISTING_SORTS }
    }
  }
}
