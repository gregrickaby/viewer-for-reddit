'use server'

import type { ReactNode } from 'react'
import * as z from 'zod'

import { ActivityItems } from '@/components/feed/activity-list'
import { colorPostFlairs } from '@/components/feed/color-flairs'
import { HomePosts } from '@/components/feed/home-posts'
import {
  SearchCommunityRows,
  SearchPersonRows,
  SearchPostRows,
} from '@/components/search/search-rows'
import type { ActionResult } from '@/lib/actions/result'
import { invalid, runInPlace } from '@/lib/actions/run-action'
import { MAX_SHOWN, type MoreSource } from '@/lib/feed/feed-more'
import { isCommunityFeed } from '@/lib/feed/feed-source'
import { CommunityNames } from '@/lib/reddit/community-names'
import { optionalRead } from '@/lib/reddit/optional-read'
import {
  getSaved,
  getUserListing,
  searchCommunityPosts,
  searchPeople,
  searchPosts,
  searchSubreddits,
} from '@/lib/reddit/people'
import { getFeed, getMyMultis } from '@/lib/reddit/reads'
import { Fullname } from '@/lib/reddit/schemas/fullname'
import { getSettings } from '@/lib/settings'
import {
  FEED_SORTS,
  isFlairName,
  PROFILE_TABS,
  SAVED_TYPES,
  SEARCH_TABS,
  TIME_RANGES,
  type FeedQuery,
} from '@/lib/url-state'
import { fullnameOf } from '@/lib/view-models'

const Request = z.object({
  // Names are validated where the path is built (`getFeed`, `getUserListing`), like a URL segment.
  source: z.discriminatedUnion('type', [
    z.object({ type: z.literal('home') }),
    z.object({
      type: z.literal('subreddit'),
      name: CommunityNames,
      flair: z.string().refine(isFlairName).optional(),
    }),
    z.object({ type: z.literal('multi'), owner: z.string().max(50), name: z.string().max(50) }),
    z.object({ type: z.literal('saved'), filter: z.enum(SAVED_TYPES) }),
    z.object({ type: z.literal('user'), name: z.string().max(50), tab: z.enum(PROFILE_TABS) }),
    z.object({
      type: z.literal('search'),
      q: z.string().trim().min(1).max(100),
      tab: z.enum(SEARCH_TABS),
      // Validated where the path is built (`searchCommunityPosts`).
      community: z.string().max(23).optional(),
    }),
  ]),
  sort: z.enum(FEED_SORTS),
  t: z.enum(TIME_RANGES),
  after: Fullname,
  count: z.number().int().min(0).max(10_000),
  shown: z.array(Fullname).max(MAX_SHOWN).default([]),
})

interface MoreFeed {
  items: ReactNode
  after: string | null
  /** The fullnames of this page's items. */
  names: string[]
}

/** Leaves out what is already on screen, and names what is left. */
function unseen<T>(items: T[], nameOf: (item: T) => string, shown: ReadonlySet<string>) {
  const fresh = items.filter((item) => !shown.has(nameOf(item)))
  return { fresh, names: fresh.map(nameOf) }
}

/** One page of `source`, drawn the way its first page was. */
async function renderPage(
  source: MoreSource,
  query: FeedQuery,
  shown: ReadonlySet<string>,
): Promise<MoreFeed> {
  if (source.type === 'search') {
    if (source.tab === 'communities' || source.tab === 'people') {
      const [{ blurNsfw }, page, multis] = await Promise.all([
        getSettings(),
        source.tab === 'people' ? searchPeople(source.q, query) : searchSubreddits(source.q, query),
        source.tab === 'communities'
          ? optionalRead('feed-multis', getMyMultis, undefined)
          : undefined,
      ])
      const { fresh, names } = unseen(page.items, (item) => item.fullname, shown)
      return {
        items:
          source.tab === 'people' ? (
            <SearchPersonRows blurNsfw={blurNsfw} items={fresh} />
          ) : (
            <SearchCommunityRows blurNsfw={blurNsfw} items={fresh} multis={multis} />
          ),
        after: page.after,
        names,
      }
    }
    const [{ blurNsfw }, page] = await Promise.all([
      getSettings(),
      source.community
        ? searchCommunityPosts(source.community, source.q, query)
        : searchPosts(source.q, query),
    ])
    const { fresh, names } = unseen(page.items, fullnameOf, shown)
    return {
      items: <SearchPostRows blurNsfw={blurNsfw} items={fresh} now={Date.now()} />,
      after: page.after,
      names,
    }
  }

  const { blurNsfw, feedView } = await getSettings()
  const now = Date.now()
  if (source.type === 'home' || source.type === 'subreddit' || source.type === 'multi') {
    // A community's own page names each post's author and doesn't ask for the community's look.
    const own = isCommunityFeed(source)
    const page = await getFeed(source, query, { communityDetail: !own })
    const unshown = unseen(page.items, (post) => post.fullname, shown)
    const { names } = unshown
    const fresh =
      own && source.type === 'subreddit'
        ? await colorPostFlairs(unshown.fresh, source.name)
        : unshown.fresh
    return {
      names,
      items: (
        <HomePosts
          blurNsfw={blurNsfw}
          byline={own ? 'author' : 'community'}
          now={now}
          posts={fresh}
          view={feedView}
        />
      ),
      after: page.after,
    }
  }
  const page =
    source.type === 'saved'
      ? await getSaved(source.filter, query)
      : await getUserListing(source.name, source.tab, query)
  const { fresh, names } = unseen(page.items, fullnameOf, shown)
  return {
    names,
    items: <ActivityItems blurNsfw={blurNsfw} items={fresh} now={now} view={feedView} />,
    after: page.after,
  }
}

/**
 * The next page of a feed, rendered on the server. The infinite-scroll island
 * appends it as is, so the browser never sees or parses Reddit's JSON.
 */
export async function loadMoreFeed(input: unknown): Promise<ActionResult<MoreFeed>> {
  const parsed = Request.safeParse(input)
  if (!parsed.success) return invalid()
  const { source, sort, t, after, count, shown } = parsed.data

  const query = { sort, t, after, before: null, count }
  return runInPlace(() => renderPage(source, query, new Set(shown)))
}
