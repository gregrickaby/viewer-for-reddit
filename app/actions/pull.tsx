'use server'

import type { ReactNode } from 'react'
import * as z from 'zod'

import { drawActive } from '@/components/feed/active-section'
import { drawListing } from '@/components/feed/listing-feed'
import { drawSaved } from '@/components/feed/saved-list'
import { drawMultis } from '@/components/multi/multi-list'
import { drawActivity } from '@/components/profile/profile-sections'
import { drawResults, readResults } from '@/components/search/search-results'
import { drawSubscriptions } from '@/components/subscriptions/subscription-section'
import { drawThread } from '@/components/thread/thread-section'
import type { ActionResult } from '@/lib/actions/result'
import { invalid, runAction } from '@/lib/actions/run-action'
import { getUsername } from '@/lib/auth/session'
import { feedRoute } from '@/lib/feed/feed-route'
import { isCommunityFeed } from '@/lib/feed/feed-source'
import { isOwnProfile } from '@/lib/profile'
import { getActiveThreads } from '@/lib/reddit/active'
import { CommunityNames } from '@/lib/reddit/community-names'
import { RedditAuthError, RedditForbiddenError, RedditNotFoundError } from '@/lib/reddit/errors'
import { isThingId } from '@/lib/reddit/names'
import { getSaved, getUserListing } from '@/lib/reddit/people'
import { uncached } from '@/lib/reddit/reader-cache'
import { getFeed, getMyMultis, getMySubscriptions } from '@/lib/reddit/reads'
import { Fullname } from '@/lib/reddit/schemas/fullname'
import { getThread } from '@/lib/reddit/thread'
import { requestTime } from '@/lib/request-time'
import {
  FEED_SORTS,
  isFlairName,
  parseFeedQuery,
  parseThreadQuery,
  PROFILE_TABS,
  SAVED_TYPES,
  SEARCH_TABS,
  SUBSCRIPTION_TABS,
  TIME_RANGES,
} from '@/lib/url-state'

const Query = z.object({
  sort: z.enum(FEED_SORTS),
  t: z.enum(TIME_RANGES),
  after: Fullname.nullable(),
  before: Fullname.nullable(),
  count: z.number().int().min(0).max(10_000),
})

// Names are validated where the path is built (`getFeed`, `getUserListing`), like a URL segment.
const Request = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('thread'),
    id: z.string().refine(isThingId),
    focus: z.string().refine(isThingId).nullable(),
    search: z.object({
      sort: z.string().optional(),
      more: z.string().max(500).optional(),
      q: z.string().max(100).optional(),
    }),
  }),
  // Strict: an address or sort list sent along is turned away, never used.
  z.strictObject({
    type: z.literal('listing'),
    source: z.discriminatedUnion('type', [
      z.object({ type: z.literal('home') }),
      z.object({
        type: z.literal('subreddit'),
        name: CommunityNames,
        flair: z.string().refine(isFlairName).optional(),
      }),
      z.object({ type: z.literal('multi'), owner: z.string().max(50), name: z.string().max(50) }),
    ]),
    mine: z.boolean().optional(),
    query: Query,
  }),
  z.object({ type: z.literal('saved'), filter: z.enum(SAVED_TYPES), query: Query }),
  z.object({
    type: z.literal('search'),
    q: z.string().min(1).max(512),
    tab: z.enum(SEARCH_TABS),
    // Validated where the path is built (`searchCommunityPosts`).
    community: z.string().max(23).optional(),
    query: Query,
  }),
  z.object({
    type: z.literal('profile'),
    username: z.string().max(50),
    section: z.enum([...PROFILE_TABS, 'saved']),
    query: Query,
  }),
  z.object({ type: z.literal('active') }),
  z.object({
    type: z.literal('subreddits'),
    tab: z.enum(SUBSCRIPTION_TABS).default('communities'),
    q: z.string().max(50).default(''),
  }),
  z.object({ type: z.literal('multis') }),
])

type Input = z.input<typeof Request>
type Subscriptions = Extract<Input, { type: 'subreddits' }>

/** The tab and filter have defaults when the request is read, but a caller names both. */
export type PullRequest = Exclude<Input, Subscriptions> | Required<Subscriptions>

/** Reads one section and draws it the way its page did. */
async function draw(request: z.output<typeof Request>): Promise<ReactNode> {
  switch (request.type) {
    case 'thread': {
      const { id, focus } = request
      const query = parseThreadQuery(request.search)
      return drawThread(await getThread({ id, query, focusCommentId: focus }), query)
    }
    case 'listing': {
      const { source, mine } = request
      const route = feedRoute(source, mine)
      if (!route) throw new RedditNotFoundError()
      const { after, before, count, sort, t } = request.query
      const query = parseFeedQuery(
        { sort, t, after: after ?? undefined, before: before ?? undefined, count: String(count) },
        route.sorts,
      )
      const page = await getFeed(source, query, { communityDetail: !isCommunityFeed(source) })
      return drawListing({ ...route, source, query }, page)
    }
    case 'saved':
      return drawSaved(request, await getSaved(request.filter, request.query))
    case 'search': {
      const { q, tab, query, community } = request
      return drawResults(request, await readResults(q, tab, query, community))
    }
    case 'profile': {
      const { username, section, query } = request
      const page =
        section === 'saved'
          ? await getSaved('all', query)
          : await getUserListing(username, section, query)
      return drawActivity(request, page)
    }
    case 'active':
      return drawActive(await getActiveThreads(await requestTime()))
    case 'subreddits':
      return drawSubscriptions(request, await uncached(getMySubscriptions))
    case 'multis':
      return drawMultis(await uncached(getMyMultis))
  }
}

/**
 * The section on screen (a feed's first page, a post and its comments, or one of the reader's
 * lists) as Reddit has it now, for pull to refresh. Nothing else on the page is read.
 */
export async function loadPulled(input: PullRequest): Promise<ActionResult<ReactNode>> {
  const parsed = Request.safeParse(input)
  if (!parsed.success) return invalid()
  const request = parsed.data
  // A refused pull keeps the screen, so an ended session is said, not signed out on.
  return runAction(
    async () => {
      const username = await getUsername()
      if (!username) throw new RedditAuthError()
      // Saved items are the reader's own, so they are only drawn under their own profile.
      if (request.type === 'profile' && request.section === 'saved') {
        if (!isOwnProfile(username, request.username)) throw new RedditForbiddenError('private')
      }
      return draw(request)
    },
    { keepPage: true },
  )
}
