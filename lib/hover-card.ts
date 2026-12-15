/*
 * Which link opens which hover card. Pure, so the server components that draw the
 * links and the island that loads the cards share it.
 */

/** The id of the one hover card popover. Links name it in `interestfor`. */
export const HOVER_CARD_ID = 'hover-card'

export interface HoverCardTarget {
  kind: 'subreddit' | 'user'
  name: string
  /** Case-insensitive, like Reddit names: one card per subreddit or user. */
  key: string
}

const SUBREDDIT_PATH = /^\/r\/([^/]+)\/?$/
const USER_PATH = /^\/user\/([^/]+)\/?$/

/** The card a link's path asks for: `/r/<name>` or `/user/<name>`, nothing deeper. */
export function hoverCardTarget(pathname: string): HoverCardTarget | null {
  const subreddit = SUBREDDIT_PATH.exec(pathname)?.[1]
  if (subreddit) return { kind: 'subreddit', name: subreddit, key: `r:${subreddit.toLowerCase()}` }
  const user = USER_PATH.exec(pathname)?.[1]
  if (user) return { kind: 'user', name: user, key: `u:${user.toLowerCase()}` }
  return null
}
