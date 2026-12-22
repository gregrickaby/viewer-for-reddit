import { isPseudoSubreddit } from '@/lib/feed/feed-source'

/*
 * Which link opens which hover card. Pure, so the server components that draw the
 * links and the island that loads the cards share it.
 */

/** The id of the one hover card popover. Links name it in `interestfor`. */
export const HOVER_CARD_ID = 'hover-card'

interface HoverCardTarget {
  kind: 'subreddit' | 'user'
  name: string
  /** Case-insensitive, like Reddit names: one card per subreddit or user. */
  key: string
}

const SUBREDDIT_PATH = /^\/r\/([^/]+)\/?$/
const USER_PATH = /^\/user\/([^/]+)\/?$/
const NAME = /^[\w-]+$/

/** The card a link's path asks for: `/r/<name>` or `/user/<name>`, nothing deeper. */
export function hoverCardTarget(pathname: string): HoverCardTarget | null {
  const subreddit = SUBREDDIT_PATH.exec(pathname)?.[1]
  // Joined names, r/all and r/popular have no about page, so no card.
  if (subreddit && (!NAME.test(subreddit) || isPseudoSubreddit(subreddit))) return null
  if (subreddit) return { kind: 'subreddit', name: subreddit, key: `r:${subreddit.toLowerCase()}` }
  const user = USER_PATH.exec(pathname)?.[1]
  if (user) return { kind: 'user', name: user, key: `u:${user.toLowerCase()}` }
  return null
}
