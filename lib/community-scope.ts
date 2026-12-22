import { isPseudoSubreddit } from '@/lib/feed/feed-source'
import { SUBREDDIT_PATTERN } from '@/lib/url-state'

/** A community's picture for the search box's chip, from the sidebar's list. */
export interface ScopeCommunity {
  name: string
  icon: string
  blurred: boolean
}

/**
 * The one community the page at `pathname` is in: its own page, a post in it, its submit page or
 * its search (`searching`). Null for feeds, joined communities, profiles and every other page.
 */
export function communityPlace(pathname: string): { name: string; searching: boolean } | null {
  const [first, name, third] = pathname.replace(/\/+$/, '').split('/').slice(1)
  if (first !== 'r' || !name || !SUBREDDIT_PATTERN.test(name)) return null
  // `u_` names are profiles, and Popular and All are feeds.
  if (name.startsWith('u_') || isPseudoSubreddit(name)) return null
  if (third && !['comments', 'submit', 'search'].includes(third)) return null
  return { name, searching: third === 'search' }
}
