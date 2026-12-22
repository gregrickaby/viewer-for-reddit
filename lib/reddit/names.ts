import 'server-only'

import { SUBREDDIT_PATTERN, THING_ID_BODY } from '@/lib/url-state'

/*
 * Names and ids that end up in Reddit API paths or form bodies. Anything that
 * doesn't match is rejected before a request is made, so a crafted name can't
 * reach another endpoint.
 */

const USERNAME = /^[A-Za-z0-9_-]{3,20}$/
const MULTI = /^[A-Za-z0-9_]{2,50}$/
const VOTABLE = new RegExp(`^t[13]_${THING_ID_BODY}$`)
const COMMENT = new RegExp(`^t1_${THING_ID_BODY}$`)
const POST = new RegExp(`^t3_${THING_ID_BODY}$`)
const ACCOUNT = new RegExp(`^t2_${THING_ID_BODY}$`)
/** Exported for Server Action schemas, which validate the same shapes with Zod. */
export const THING_ID_PATTERN = new RegExp(`^${THING_ID_BODY}$`)
export const LIVE_ID_PATTERN = /^[a-z0-9]{10,16}$/
export const LIVE_CURSOR_PATTERN = /^LiveUpdate_[0-9a-f-]{36}$/

/**
 * A community, or a person's profile subreddit, `u_<username>`, whose name can be longer
 * and hold hyphens.
 */
export function isSubredditName(value: string): boolean {
  return SUBREDDIT_PATTERN.test(value) || memberUsername(value) !== null
}

/**
 * How many communities one address may join. Reddit takes long lists, but each name adds up to
 * 22 characters to the request path and a name to the page's heading, so 25 keeps the path under
 * about 600 characters and the heading readable.
 */
export const MAX_JOINED_SUBREDDITS = 25

/**
 * The communities in a joined address, `pics+aww`, without repeats (names are not case
 * sensitive; the first spelling stays), or null when any part is empty or isn't a community
 * name, or there are more than `MAX_JOINED_SUBREDDITS` parts. A single name is a list of one.
 * Only the listing read uses this: every other place checks with `isSubredditName`, which
 * rejects the `+`.
 */
export function joinedSubreddits(value: string): string[] | null {
  const parts = value.split('+')
  if (parts.length > MAX_JOINED_SUBREDDITS) return null
  if (!parts.every(isSubredditName)) return null
  const seen = new Set<string>()
  return parts.filter((part) => {
    const key = part.toLowerCase()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function isUsername(value: string): boolean {
  return USERNAME.test(value)
}

const PROFILE_PREFIX = 'u_'

/** A multi member: a community, or a person stored as their profile subreddit, `u_<username>`. */
export function isMultiMember(value: string): boolean {
  if (value.startsWith(PROFILE_PREFIX)) return memberUsername(value) !== null
  return isSubredditName(value)
}

/** The multi member name for a person. */
export function profileMember(username: string): string {
  return `${PROFILE_PREFIX}${username}`
}

/** The username behind a `u_` member, or null for a community. */
export function memberUsername(member: string): string | null {
  if (!member.startsWith(PROFILE_PREFIX)) return null
  const username = member.slice(PROFILE_PREFIX.length)
  return isUsername(username) ? username : null
}

/**
 * How a multi member reads and where it links: `u/spez` and `/user/spez`, or `r/pics` and
 * `/r/pics`.
 */
export function memberDisplay(member: string): { label: string; href: string } {
  const username = memberUsername(member)
  return username
    ? { label: `u/${username}`, href: `/user/${username}` }
    : { label: `r/${member}`, href: `/r/${member}` }
}

export function isMultiName(value: string): boolean {
  return MULTI.test(value)
}

/** A post or comment id without its `t3_` or `t1_` prefix, as in `/comments/abc123`. */
export function isThingId(value: string): boolean {
  return THING_ID_PATTERN.test(value)
}

/** Posts (`t3_`) and comments (`t1_`): the things that can be voted on, saved, and replied to. */
export function isVotableFullname(value: string): boolean {
  return VOTABLE.test(value)
}

/** A comment (`t1_`): the only thing that can be edited here. */
export function isCommentFullname(value: string): boolean {
  return COMMENT.test(value)
}

/** An account (`t2_`), as `author_fullname` names a comment's writer. */
export function isAccountFullname(value: string): boolean {
  return ACCOUNT.test(value)
}

/** A post (`t3_`). */
export function isPostFullname(value: string): boolean {
  return POST.test(value)
}

/** A live thread id, as in `/live/1hnbhsgiy1dhh`. */
export function isLiveId(value: string): boolean {
  return LIVE_ID_PATTERN.test(value)
}

/** The `after`/`before` cursor of a live thread's update listing. */
export function isLiveCursor(value: string): boolean {
  return LIVE_CURSOR_PATTERN.test(value)
}

/** What a custom feed's members are: "communities", "people", or "communities and people". */
export function memberKinds(
  members: string[],
): 'communities' | 'people' | 'communities and people' {
  const people = members.filter((member) => memberUsername(member) !== null).length
  if (people === 0) return 'communities'
  return people === members.length ? 'people' : 'communities and people'
}
