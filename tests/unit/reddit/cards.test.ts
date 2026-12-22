import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sample } from '@/tests/helpers/fixtures'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const requireAuth = vi.fn(async () => ({ accessToken: 'tok', username: 'reader_one' }))
vi.mock('@/lib/auth/session', () => ({ requireAuth }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const { clearHoverCards, getHoverCard, READER_LIMIT } = await import('@/lib/reddit/cards')
const { RedditRateLimitError } = await import('@/lib/reddit/errors')
const { recordRateLimit, resetRateLimit } = await import('@/lib/reddit/rate-limit')

const T0 = 1_800_000_000_000

function about(overrides: Record<string, unknown> = {}) {
  const data = sample('Subreddit', (value) => value.subreddit_type === 'public')
  return { kind: 't5', data: { ...data, display_name: 'pics', ...overrides } }
}

function account(overrides: Record<string, unknown> = {}) {
  return { kind: 't2', data: { ...sample('Account'), name: 'spez', ...overrides } }
}

beforeEach(() => {
  redditFetch.mockReset()
  requireAuth.mockClear()
})
afterEach(() => {
  clearHoverCards()
  resetRateLimit()
  vi.useRealTimers()
})

describe('getHoverCard', () => {
  it('reads a subreddit once and serves later hovers from the cache, for any reader', async () => {
    redditFetch.mockResolvedValue(about({ user_is_subscriber: true }))
    const first = await getHoverCard('subreddit', 'pics', T0)
    expect(redditFetch).toHaveBeenCalledWith('/r/pics/about', { token: 'tok' })
    expect(first).toMatchObject({ kind: 'subreddit', subreddit: { name: 'pics' } })
    // Only public fields are kept: nothing about the reader who fetched it.
    expect(Object.keys(first.kind === 'subreddit' ? first.subreddit : {}).sort()).toEqual([
      'description',
      'icon',
      'name',
      'nsfw',
      'subscribers',
      'title',
    ])

    const sessionsRead = requireAuth.mock.calls.length
    requireAuth.mockResolvedValueOnce({ accessToken: 'other', username: 'reader_two' })
    expect(await getHoverCard('subreddit', 'PICS', T0 + 60_000)).toEqual(first)
    expect(redditFetch).toHaveBeenCalledTimes(1)
    // A cached card still needs a session.
    expect(requireAuth).toHaveBeenCalledTimes(sessionsRead + 1)
  })

  it('describes a subreddit in plain text, and leaves out a blank description', async () => {
    redditFetch.mockResolvedValueOnce(
      about({
        public_description: '[Photos](https://example.com)',
        public_description_html: '<p><a href="https://example.com">Photos</a>.</p>',
      }),
    )
    expect(await getHoverCard('subreddit', 'pics', T0)).toMatchObject({
      subreddit: { description: 'Photos.' },
    })
    clearHoverCards()
    redditFetch.mockResolvedValueOnce(
      about({ public_description: '   ', public_description_html: null }),
    )
    expect(await getHoverCard('subreddit', 'pics', T0)).toMatchObject({
      subreddit: { description: null },
    })
  })

  it('reads again once the cached card is six hours old', async () => {
    redditFetch.mockResolvedValue(about())
    await getHoverCard('subreddit', 'pics', T0)
    await getHoverCard('subreddit', 'pics', T0 + 6 * 60 * 60 * 1000)
    expect(redditFetch).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['private', { subreddit_type: 'private' }],
    ['quarantined', { quarantine: true }],
  ])('never shares a %s subreddit between readers', async (_label, overrides) => {
    redditFetch.mockResolvedValue(about(overrides))
    await getHoverCard('subreddit', 'pics', T0)
    await getHoverCard('subreddit', 'pics', T0 + 1000)
    expect(redditFetch).toHaveBeenCalledTimes(2)
  })

  it('keeps a restricted subreddit, which anyone may read', async () => {
    redditFetch.mockResolvedValue(about({ subreddit_type: 'restricted' }))
    await getHoverCard('subreddit', 'pics', T0)
    await getHoverCard('subreddit', 'pics', T0 + 1000)
    expect(redditFetch).toHaveBeenCalledTimes(1)
  })

  it('caches users without whether the reader follows them', async () => {
    redditFetch.mockResolvedValue(account())
    const card = await getHoverCard('user', 'spez', T0)
    expect(redditFetch).toHaveBeenCalledWith('/user/spez/about', { token: 'tok' })
    expect(card.kind).toBe('user')
    expect(Object.keys(card.kind === 'user' ? card.user : {}).sort()).toEqual([
      'createdUtc',
      'icon',
      'karma',
      'name',
      'nsfw',
    ])
    await getHoverCard('user', 'spez', T0 + 1000)
    expect(redditFetch).toHaveBeenCalledTimes(1)
  })

  it('caches a suspended account as suspended', async () => {
    redditFetch.mockResolvedValue({ kind: 't2', data: { name: 'gone_user', is_suspended: true } })
    expect(await getHoverCard('user', 'gone_user', T0)).toEqual({
      kind: 'suspended',
      name: 'gone_user',
    })
    await getHoverCard('user', 'gone_user', T0 + 1000)
    expect(redditFetch).toHaveBeenCalledTimes(1)
  })

  it('caps how many cards one reader can load from Reddit in a minute', async () => {
    // The error stamps `endsAt` from Date.now(), so freeze the clock for an exact comparison.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(T0)
    redditFetch.mockResolvedValue(about())
    for (let index = 0; index < READER_LIMIT; index++) {
      await getHoverCard('subreddit', `sub_${index}`, T0 + index)
    }
    await expect(getHoverCard('subreddit', 'one_more', T0 + 30_000)).rejects.toEqual(
      new RedditRateLimitError(30),
    )
    expect(redditFetch).toHaveBeenCalledTimes(READER_LIMIT)

    // Cached cards still show, and other readers have their own allowance.
    await getHoverCard('subreddit', 'sub_0', T0 + 30_000)
    requireAuth.mockResolvedValueOnce({ accessToken: 'other', username: 'reader_two' })
    await getHoverCard('subreddit', 'one_more', T0 + 30_000)
    expect(redditFetch).toHaveBeenCalledTimes(READER_LIMIT + 1)

    // A minute after the first read, the first reader may load again.
    await getHoverCard('subreddit', 'later', T0 + 60_000)
    expect(redditFetch).toHaveBeenCalledTimes(READER_LIMIT + 2)
  })

  it("leaves the last of the reader's budget to page loads", async () => {
    // The error stamps `endsAt` from Date.now(), so freeze the clock for an exact comparison.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(T0)
    recordRateLimit(
      'tok',
      new Headers({ 'x-ratelimit-remaining': '20', 'x-ratelimit-reset': '45' }),
      T0,
    )
    await expect(getHoverCard('subreddit', 'pics', T0)).rejects.toEqual(
      new RedditRateLimitError(45),
    )
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('does not cache a failed read', async () => {
    redditFetch.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(about())
    await expect(getHoverCard('subreddit', 'pics', T0)).rejects.toThrow('boom')
    await getHoverCard('subreddit', 'pics', T0 + 1000)
    await getHoverCard('subreddit', 'pics', T0 + 2000)
    expect(redditFetch).toHaveBeenCalledTimes(2)
  })
})
