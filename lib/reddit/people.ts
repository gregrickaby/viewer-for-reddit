import 'server-only'

import * as z from 'zod'

import {
  PAGE_SIZE,
  SEARCH_SORTS,
  usesTimeRange,
  type FeedQuery,
  type ProfileTab,
  type SavedType,
} from '@/lib/url-state'
import type { ListItem, Page, ProfileView, SubredditView } from '@/lib/view-models'

import { redditFetch } from './client'
import { RedditApiError, RedditNotFoundError, RedditSchemaError } from './errors'
import { parseListing, parseResponse } from './listing'
import { mapComment } from './mappers/comment'
import { mapAccountRow, mapSubreddit, mapUser } from './mappers/community'
import { mapPost } from './mappers/post'
import { isSubredditName, isUsername } from './names'
import { requireReader } from './reader'
import { ProfileThing } from './schemas/account'
import { CommentThing } from './schemas/comment'
import { LinkThing } from './schemas/link'
import { SubredditThing } from './schemas/subreddit'

/*
 * Reads for saved items, profiles, and subreddit search.
 */

const PostOrComment = z.discriminatedUnion('kind', [LinkThing, CommentThing])

function cursors(query: Pick<FeedQuery, 'after' | 'before' | 'count'>) {
  return {
    limit: PAGE_SIZE,
    after: query.after,
    before: query.before,
    count: query.count || undefined,
  }
}

async function mixedListing(
  path: string,
  query: Record<string, string | number | null | undefined>,
): Promise<Page<ListItem>> {
  const { accessToken, username } = await requireReader()
  const json = await redditFetch(path, { token: accessToken, query })
  const listing = parseListing(json, PostOrComment, path)
  return {
    items: listing.items.map((thing): ListItem =>
      thing.kind === 't3'
        ? { kind: 'post', post: mapPost(thing.data, username) }
        : { kind: 'comment', comment: mapComment(thing.data, username) },
    ),
    after: listing.after,
    before: listing.before,
  }
}

/** The viewer's saved posts and comments, newest first. */
export async function getSaved(type: SavedType, query: FeedQuery): Promise<Page<ListItem>> {
  const { username } = await requireReader()
  return mixedListing(`/user/${username}/saved`, {
    ...cursors(query),
    type: type === 'all' ? undefined : type,
  })
}

/** Someone's posts and comments: all of them, or one kind. */
export async function getUserListing(
  username: string,
  tab: ProfileTab,
  query: FeedQuery,
): Promise<Page<ListItem>> {
  if (!isUsername(username)) throw new RedditNotFoundError()
  return mixedListing(`/user/${username}/${tab}`, {
    ...cursors(query),
    sort: query.sort,
    t: usesTimeRange(query.sort) ? query.t : undefined,
  })
}

/** The profile header: karma, cake day, avatar, and whether the viewer follows them. */
export async function getProfile(username: string): Promise<ProfileView> {
  if (!isUsername(username)) throw new RedditNotFoundError()
  const { accessToken } = await requireReader()
  const path = `/user/${username}/about`
  const json = await redditFetch(path, { token: accessToken })
  const { data } = parseResponse(json, ProfileThing, path)
  return 'is_suspended' in data
    ? { kind: 'suspended', name: data.name }
    : { kind: 'active', user: mapUser(data) }
}

/** Communities matching `q`, NSFW included. */
export async function searchSubreddits(q: string, query: FeedQuery): Promise<Page<SubredditView>> {
  const { accessToken } = await requireReader()
  const path = '/subreddits/search'
  const json = await redditFetch(path, {
    token: accessToken,
    query: { ...cursors(query), q, include_over_18: 'on' },
  })
  const listing = parseListing(json, SubredditThing, path)
  return {
    items: listing.items.map((thing) => mapSubreddit(thing.data)),
    after: listing.after,
    before: listing.before,
  }
}

/** People matching `q`, as rows with a Follow button. */
export async function searchPeople(q: string, query: FeedQuery): Promise<Page<SubredditView>> {
  const { accessToken } = await requireReader()
  const path = '/users/search'
  const json = await redditFetch(path, {
    token: accessToken,
    query: { ...cursors(query), q, include_over_18: 'on' },
  })
  // Suspended accounts come back with only a name, so there is nothing to follow.
  const listing = parseListing(json, ProfileThing, path)
  return {
    items: listing.items.flatMap(({ data }) =>
      'is_suspended' in data ? [] : [mapAccountRow(data)],
    ),
    after: listing.after,
    before: listing.before,
  }
}

/** A search's sort, and its time when it is less than all of it. */
function orderOf({ sort, t }: FeedQuery) {
  return {
    sort: SEARCH_SORTS.find((value) => value === sort) ?? SEARCH_SORTS[0],
    ...(t === 'all' ? {} : { t }),
  }
}

/** Posts matching `q` across Reddit, in the query's order. */
export async function searchPosts(q: string, query: FeedQuery): Promise<Page<ListItem>> {
  return postSearch('/search', q, query)
}

/** Posts matching `q` in one community, in the query's order. */
export async function searchCommunityPosts(
  community: string,
  q: string,
  query: FeedQuery,
): Promise<Page<ListItem>> {
  if (!isSubredditName(community)) throw new RedditNotFoundError()
  return postSearch(`/r/${community}/search`, q, query, { restrict_sr: 'on' })
}

async function postSearch(
  path: string,
  q: string,
  query: FeedQuery,
  extra: Record<string, string> = {},
): Promise<Page<ListItem>> {
  const { accessToken } = await requireReader()
  const json = await redditFetch(path, {
    token: accessToken,
    query: {
      ...cursors(query),
      ...extra,
      q,
      type: 'link',
      ...orderOf(query),
      include_over_18: 'on',
    },
  })
  const listing = parseListing(json, LinkThing, path)
  return {
    items: listing.items.map((thing): ListItem => ({ kind: 'post', post: mapPost(thing.data) })),
    after: listing.after,
    before: listing.before,
  }
}

/** How many communities the All tab and its side panel show. */
const ALL_COMMUNITIES = 3

/** How many people the side panel shows. */
const PANEL_PEOPLE = 3

interface SearchAllResult {
  communities: SubredditView[]
  posts: Page<ListItem>
}

/** The kind of thing a listing holds, from its first child. An empty listing has none. */
function listingKind(json: unknown): string | null {
  const children = (json as { data?: { children?: { kind?: unknown }[] } } | null)?.data?.children
  const kind = children?.[0]?.kind
  return typeof kind === 'string' ? kind : null
}

/**
 * Reddit answers a search for communities and posts together with an array of two listings, and
 * a search it can't combine (a ":" in the query, or a cursor) with one plain listing of posts.
 */
function splitCombined(json: unknown, path: string): SearchAllResult {
  const listings: unknown[] = Array.isArray(json) ? json : [json]
  const communityListing = listings.find((listing) => listingKind(listing) === 't5')
  const postListing =
    listings.find((listing) => listingKind(listing) === 't3') ??
    listings.find((listing) => listing !== communityListing && listingKind(listing) === null)
  const posts = postListing
    ? parseListing(postListing, LinkThing, path)
    : { items: [], after: null, before: null }
  return {
    communities: communityListing
      ? parseListing(communityListing, SubredditThing, path)
          .items.slice(0, ALL_COMMUNITIES)
          .map((thing) => mapSubreddit(thing.data))
      : [],
    posts: {
      items: posts.items.map((thing): ListItem => ({ kind: 'post', post: mapPost(thing.data) })),
      after: posts.after,
      before: posts.before,
    },
  }
}

/**
 * What the All tab shows: up to three communities and the first posts, from one call. A query
 * with a ":" or a cursor asks for posts only, and so does the retry when Reddit rejects the
 * combined call with a 4xx. A 5xx is Reddit failing, so it is thrown.
 */
export async function searchAll(q: string, query: FeedQuery): Promise<SearchAllResult> {
  if (q.includes(':') || query.after || query.before) {
    return { communities: [], posts: await searchPosts(q, query) }
  }
  const { accessToken } = await requireReader()
  const path = '/search'
  try {
    const json = await redditFetch(path, {
      token: accessToken,
      query: {
        ...cursors(query),
        q,
        type: 'sr,link',
        ...orderOf(query),
        include_over_18: 'on',
      },
    })
    return splitCombined(json, path)
  } catch (error) {
    const rejected = error instanceof RedditApiError && error.status >= 400 && error.status < 500
    if (!rejected && !(error instanceof RedditSchemaError)) throw error
    return { communities: [], posts: await searchPosts(q, query) }
  }
}

/** The first few people matching `q`, for the side panel. */
export async function searchPeoplePreview(q: string): Promise<SubredditView[]> {
  const { accessToken } = await requireReader()
  const path = '/search'
  const json = await redditFetch(path, {
    token: accessToken,
    query: { limit: PANEL_PEOPLE, q, type: 'user', sort: 'relevance', include_over_18: 'on' },
  })
  const listing = parseListing(json, ProfileThing, path)
  return listing.items.flatMap(({ data }) => ('is_suspended' in data ? [] : [mapAccountRow(data)]))
}
