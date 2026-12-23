import 'server-only'

import { cacheLife } from 'next/cache'
import { cache } from 'react'

import { rememberPath } from '@/lib/auth/ended'
import { isPseudoSubreddit } from '@/lib/feed/feed-source'
import {
  PAGE_SIZE,
  usesTimeRange,
  type FeedQuery,
  flairFilter,
  HOME_SORTS,
  isFlairName,
} from '@/lib/url-state'
import type { MeView, MultiView, Page, PostView, SubredditView } from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditNotFoundError } from './errors'
import { parseItems, parseListing, parseResponse } from './listing'
import { mapMe, mapMulti, mapSubreddit, markReadNow } from './mappers/community'
import { mapPost } from './mappers/post'
import { isMultiName, isSubredditName, isUsername, joinedSubreddits } from './names'
import { EXTRA_RESERVE, LIST_RESERVE, secondsUntilAllowed } from './rate-limit'
import { requireReader } from './reader'
import {
  ABOUT_MS,
  communitySection,
  isSettling,
  LIST_FRESH_MS,
  LIST_STALE_MS,
  ownerKey,
  readerKey,
  readThrough,
  UNSURE_JOIN,
} from './reader-cache'
import { withRecentSubscriptions } from './recent-subscriptions'
import { Me } from './schemas/account'
import { LinkThing } from './schemas/link'
import { MultiThing } from './schemas/multi'
import { MultiListResponse } from './schemas/responses'
import { SubredditThing, type RedditSubreddit } from './schemas/subreddit'

/*
 * Reads. Each function derives the token from the session itself,
 * so callers can't run it as someone else. Results are view models only.
 */

export type FeedSource =
  | { type: 'home' }
  /** `flair` shows only the posts with that flair: one community's own, never a joined one. */
  | { type: 'subreddit'; name: string; flair?: string }
  | { type: 'multi'; owner: string; name: string }

/** A community, or several joined with `+`, as a path segment; anything else is not found. */
function listingNames(name: string): string {
  const names = joinedSubreddits(name)
  if (!names) throw new RedditNotFoundError()
  return names.join('+')
}

function feedPath(source: FeedSource, sort: FeedQuery['sort']): string {
  // `relevance` and `comments` are search sorts: as a path they would read something else.
  if (!HOME_SORTS.some((value) => value === sort)) throw new RedditNotFoundError()
  switch (source.type) {
    case 'home':
      return `/${sort}`
    case 'subreddit':
      return `/r/${listingNames(source.name)}/${sort}`
    case 'multi':
      if (!isUsername(source.owner) || !isMultiName(source.name)) throw new RedditNotFoundError()
      return `/user/${source.owner}/m/${source.name}/${sort}`
  }
}

function flairPath(source: FeedSource): string {
  if (
    source.type !== 'subreddit' ||
    !isFlairName(source.flair) ||
    !isSubredditName(source.name) ||
    isPseudoSubreddit(source.name)
  ) {
    throw new RedditNotFoundError()
  }
  return `/r/${source.name}/search`
}

interface FeedOptions {
  /** Asks Reddit for each post's community picture and color (`sr_detail`). Off by default. */
  communityDetail?: boolean
}

export async function getFeed(
  source: FeedSource,
  query: FeedQuery,
  options: FeedOptions = {},
): Promise<Page<PostView>> {
  const flair = source.type === 'subreddit' ? source.flair : undefined
  const path = flair === undefined ? feedPath(source, query.sort) : flairPath(source)
  const { accessToken, username } = await requireReader()
  const json = await redditFetch(path, {
    token: accessToken,
    query: {
      limit: PAGE_SIZE,
      t: usesTimeRange(query.sort) ? query.t : undefined,
      after: query.after,
      before: query.before,
      count: query.count || undefined,
      include_over_18: 'on',
      ...(options.communityDetail ? { sr_detail: 'true' } : {}),
      // Reddit's search in the community stands in for its listing: still one call a page.
      ...(flair === undefined
        ? {}
        : { q: flairFilter(flair), restrict_sr: 'on', type: 'link', sort: query.sort }),
    },
  })
  const listing = parseListing(json, LinkThing, path)
  return {
    items: listing.items.map((item) => mapPost(item.data, username)),
    after: listing.after,
    before: listing.before,
  }
}

/**
 * A subreddit's about page as Reddit sends it, for callers that need fields the view drops.
 * One read per request, shared by the header, the sort menus and the sidebar, and kept for
 * this reader alone for `ABOUT_MS`. One read from Reddit just now is marked (`markReadNow`).
 */
export const readSubreddit = cache(async (name: string): Promise<RedditSubreddit> => {
  if (!isSubredditName(name)) throw new RedditNotFoundError()
  const { accessToken, username } = await requireReader()
  const path = `/r/${name}/about`
  let fromReddit = false
  const about = await readThrough(
    ownerKey(username, accessToken),
    communitySection(name),
    async () => {
      const json = await redditFetch(path, { token: accessToken })
      const { data } = parseResponse(json, SubredditThing, path)
      fromReddit = true
      return data
    },
    { freshMs: ABOUT_MS },
  )
  if (!fromReddit) return about
  // A copy, so the mark ends with this request and never reaches what is kept.
  const current = { ...about }
  markReadNow(current)
  return current
})

export async function getSubreddit(name: string): Promise<SubredditView> {
  return mapSubreddit(await readSubreddit(name))
}

/** Reddit caps a page at 100; ten pages covers accounts with up to 1,000 subscriptions. */
const SUBSCRIPTION_PAGES = 10

/** Whether this request is for the page at `root`, or one under it. */
function isUnder(path: string | null, root: string): boolean {
  return path !== null && (path.split('?')[0] === root || path.startsWith(`${root}/`))
}

/** The list as Reddit has it. Pages are fetched one after another: each needs the last's cursor. */
async function readSubscriptions(token: string) {
  const path = '/subreddits/mine/subscriber'
  const all: SubredditView[] = []
  let after: string | null = null

  for (let page = 0; page < SUBSCRIPTION_PAGES; page += 1) {
    const json = await redditFetch(path, { token, query: { limit: 100, after } })
    const listing = parseListing(json, SubredditThing, path)
    all.push(...listing.items.map((item) => mapSubreddit(item.data)))
    after = listing.after
    if (!after) break
  }
  return all
}

/**
 * Every subscription, communities and followed users alike. Kept for the reader for
 * `LIST_FRESH_MS`. The reader's own recent changes are laid over it. A join or leave whose
 * outcome isn't known (a timeout, for example) has none to lay, so for a while after one the
 * Subscriptions page asks Reddit.
 */
export const getMySubscriptions = cache(async (): Promise<SubredditView[]> => {
  const auth = await requireReader()
  const address = await rememberPath()
  const own = isUnder(address, '/subreddits')
  // The page about the list, and the one that picks from it, don't give way to a low budget.
  const main = own || (address?.split('?')[0]?.endsWith('/submit') ?? false)
  const listed = await readThrough(
    ownerKey(auth.username, auth.accessToken),
    'subscriptions',
    () => readSubscriptions(auth.accessToken),
    {
      freshMs: LIST_FRESH_MS,
      staleMs: LIST_STALE_MS,
      force: (own && isSettling(auth.username, UNSURE_JOIN)) || undefined,
      wait: main
        ? undefined
        : () => secondsUntilAllowed(auth.accessToken, Date.now(), LIST_RESERVE),
    },
  )

  const owner = ownerKey(auth.username, auth.accessToken) ?? ''
  return [...withRecentSubscriptions(owner, listed)].sort((a, b) =>
    a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  )
})

/**
 * The reader's custom feeds, by display name. Kept for them for `LIST_FRESH_MS`; just after a
 * change to them, the custom feed pages ask Reddit.
 */
export const getMyMultis = cache(async (): Promise<MultiView[]> => {
  const auth = await requireReader()
  const { accessToken, username } = auth
  const own = isUnder(await rememberPath(), '/multis')
  const path = '/api/multi/mine'
  return readThrough(
    ownerKey(username, accessToken),
    'multis',
    async () => {
      const json = await redditFetch(path, { token: accessToken })
      const things = parseItems(parseResponse(json, MultiListResponse, path), MultiThing, path)
      return things
        .map((thing) => mapMulti(thing.data, username))
        .sort((a, b) => a.displayName.localeCompare(b.displayName, 'en', { sensitivity: 'base' }))
    },
    {
      freshMs: LIST_FRESH_MS,
      staleMs: LIST_STALE_MS,
      force: (own && isSettling(username, 'multis')) || undefined,
      wait: own ? undefined : () => secondsUntilAllowed(auth.accessToken, Date.now(), LIST_RESERVE),
    },
  )
})

/**
 * The signed-in user's name and avatar. Identity changes rarely, so the server keeps it for the
 * reader for `LIST_FRESH_MS`, and their browser for five minutes.
 */
export async function getMe(): Promise<MeView> {
  'use cache: private'
  cacheLife({ stale: 300 })
  const auth = await requireReader()
  return readThrough(
    ownerKey(auth.username, auth.accessToken),
    'me',
    async () => {
      const json = await redditFetch('/api/v1/me', { token: auth.accessToken })
      return mapMe(parseResponse(json, Me, '/api/v1/me'))
    },
    {
      freshMs: LIST_FRESH_MS,
      // Only an account Reddit names as this reader's is kept under their name.
      keep: (me) => readerKey(me.name) === readerKey(auth.username),
      wait: () => secondsUntilAllowed(auth.accessToken, Date.now(), EXTRA_RESERVE),
    },
  )
}
