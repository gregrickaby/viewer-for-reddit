import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

import { fakeReddit } from '@/tests/helpers/reddit-api'

const session = { username: 'alice', token: 'first', path: '/home' }
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: session.token, username: session.username })),
  getUsername: vi.fn(async () => session.username),
}))
vi.mock('@/lib/auth/ended', () => ({ rememberPath: vi.fn(async () => session.path) }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: () => ({ value: `${readerTag('alice')}~abc123` }),
  })),
}))

const { getFeed, getMe, getMyMultis, getMySubscriptions } = await import('@/lib/reddit/reads')
const { castVote } = await import('@/lib/reddit/writes')
const { getRecentPosts, readerTag } = await import('@/lib/reddit/recent')
const limits = await import('@/lib/reddit/rate-limit')
const { RedditRateLimitError } = await import('@/lib/reddit/errors')
const { parseFeedQuery, HOME_SORTS } = await import('@/lib/url-state')

const home = () => getFeed({ type: 'home' }, parseFeedQuery({}, HOME_SORTS))
const reddit = (remaining: number) =>
  fakeReddit({
    headers: { 'x-ratelimit-remaining': String(remaining), 'x-ratelimit-reset': '300' },
  })

beforeEach(() => {
  limits.resetRateLimit()
  session.username = 'alice'
  session.token = 'first'
  session.path = '/home'
})
afterEach(() => vi.unstubAllGlobals())

describe('one budget a reader', () => {
  it('is not forgotten when the token is refreshed, and is nobody else’s', async () => {
    const paths = reddit(0)
    await home()
    session.token = 'second'
    await expect(home()).rejects.toBeInstanceOf(RedditRateLimitError)
    session.username = 'bob'
    session.token = 'third'
    await home()
    expect(paths).toHaveLength(2)
  })

  it('counts a request as it is sent, before Reddit answers', () => {
    const headers = new Headers({ 'x-ratelimit-remaining': '6', 'x-ratelimit-reset': '300' })
    limits.recordRateLimit('t', headers)
    const first = limits.countRequest('t')
    expect(limits.secondsUntilAllowed('t')).toBe(0)
    const second = limits.countRequest('t')
    expect(limits.secondsUntilAllowed('t')).toBeGreaterThan(0)
    first()
    second()
    expect(limits.secondsUntilAllowed('t')).toBe(0)
  })

  it('drops the extras first, keeping the sidebar lists, the feed and writes', async () => {
    const paths = reddit(limits.EXTRA_RESERVE - 1)
    await home()
    await expect(getMe()).rejects.toBeInstanceOf(RedditRateLimitError)
    expect(await getRecentPosts()).toEqual([])
    await getMySubscriptions()
    await getMyMultis()
    await castVote('t3_abc', 1)
    expect(paths).toEqual(['/best', '/subreddits/mine/subscriber', '/api/multi/mine', '/api/vote'])
  })

  it('then drops the sidebar lists, keeping the main content and writes', async () => {
    const paths = reddit(limits.LIST_RESERVE - 1)
    await home()
    await expect(getMySubscriptions()).rejects.toBeInstanceOf(RedditRateLimitError)
    await expect(getMyMultis()).rejects.toBeInstanceOf(RedditRateLimitError)
    await castVote('t3_abc', 1)
    await home()
    expect(paths).toEqual(['/best', '/api/vote', '/best'])
  })

  it.each([
    ['/subreddits', getMySubscriptions],
    ['/submit', getMySubscriptions],
    ['/r/pics/submit', getMySubscriptions],
    ['/multis', getMyMultis],
  ])('reads the list %s is about, however little is left', async (path, read) => {
    const paths = reddit(limits.MIN_REMAINING)
    await home()
    session.path = path
    await read()
    expect(paths).toHaveLength(2)
  })
})
