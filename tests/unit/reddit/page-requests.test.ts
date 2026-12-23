import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeReddit } from '@/tests/helpers/reddit-api'

/*
 * What a repeat visit to each main page asks of Reddit. Each page is the reads it makes,
 * through the real client and a fake `fetch`. A change that raises a number here spends the
 * reader's budget on every visit. Each number is exact, so a read the test stops making fails it.
 */

const session = { username: 'alice', path: '/home' }
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: session.username })),
  getUsername: vi.fn(async () => session.username),
}))
vi.mock('@/lib/auth/ended', () => ({ rememberPath: vi.fn(async () => session.path) }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: () => ({ value: `${readerTag(session.username)}.abc123` }),
  })),
}))

const { getFeed, getMe, getMyMultis, getMySubscriptions, getSubreddit } =
  await import('@/lib/reddit/reads')
const { getCommunityPanel } = await import('@/lib/reddit/community-panel')
const { getPostingCommunity, getPostingRules } = await import('@/lib/reddit/posting')
const { getProfile, getSaved, getUserListing, searchAll, searchPeople } =
  await import('@/lib/reddit/people')
const { getRecentPosts, readerTag } = await import('@/lib/reddit/recent')
const { getReplyTargets } = await import('@/lib/reddit/reply-targets')
const { getThread } = await import('@/lib/reddit/thread')
const { resetRateLimit } = await import('@/lib/reddit/rate-limit')
const { parseFeedQuery, HOME_SORTS, parseThreadQuery } = await import('@/lib/url-state')

const query = parseFeedQuery({}, HOME_SORTS)

/** The signed-in shell: the account button and the sidebar's lists. */
const shell = () => Promise.all([getMe(), getMySubscriptions(), getMyMultis()])

/** A community's header and sidebar. */
const about = async (name: string) => {
  await getSubreddit(name)
  await getCommunityPanel(name)
}

const PAGES: [string, string, number, () => Promise<unknown>][] = [
  ['Home', '/home', 2, () => Promise.all([getFeed({ type: 'home' }, query), getRecentPosts()])],
  [
    'a community',
    '/r/pics',
    1,
    () => Promise.all([about('pics'), getFeed({ type: 'subreddit', name: 'pics' }, query)]),
  ],
  [
    'a post',
    '/r/pics/comments/abc123/x',
    1,
    async () => {
      await getThread({ id: 'abc123', query: parseThreadQuery({}), focusCommentId: null })
      await about('pics')
    },
  ],
  [
    'a profile',
    '/user/bob',
    3,
    () =>
      Promise.all([
        getProfile('bob'),
        getUserListing('bob', 'overview', query),
        getReplyTargets(['t1_abc']),
      ]),
  ],
  [
    'search',
    '/search?q=fern',
    2,
    () => Promise.all([searchAll('fern', query), searchPeople('fern', query)]),
  ],
  ['/submit', '/submit', 0, () => getMySubscriptions()],
  [
    'a community’s submit page',
    '/r/pics/submit',
    2,
    async () => {
      await getPostingCommunity('pics')
      await getPostingRules('pics')
    },
  ],
  ['Saved', '/saved', 2, () => Promise.all([getSaved('all', query), getReplyTargets(['t1_abc'])])],
  ['Subscriptions', '/subreddits', 0, () => Promise.all([getMySubscriptions(), getMyMultis()])],
  ['Custom feeds', '/multis', 0, () => getMyMultis()],
]

beforeEach(() => resetRateLimit())

describe('Reddit requests on a repeat visit', () => {
  it.each(PAGES)('%s asks exactly its target', async (_, path, target, page) => {
    session.path = path
    const paths = fakeReddit()
    const visit = () => Promise.all([shell(), page()])
    await visit()
    paths.length = 0
    await visit()
    expect(paths.length, paths.join('\n')).toBe(target)
  })
})
