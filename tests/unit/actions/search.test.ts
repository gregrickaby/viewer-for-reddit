import { beforeEach, describe, expect, it, vi } from 'vitest'

import { subredditView } from '@/tests/helpers/views'

const searchSubreddits = vi.fn(async (_q: string, _query: unknown) => ({
  items: [subredditView()],
  after: null,
  before: null,
}))
vi.mock('@/lib/reddit/people', () => ({ searchSubreddits }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
const requireAuth = vi.fn(async () => ({ accessToken: 'tok', username: 'reader_one' }))
vi.mock('@/lib/auth/session', () => ({
  requireAuth,
  SessionUnavailableError: class extends Error {},
}))

const { suggestCommunities } = await import('@/app/actions/search')
const { recordRateLimit, resetRateLimit, suggestionAllowance } =
  await import('@/lib/reddit/rate-limit')
const { RedditNotFoundError } = await import('@/lib/reddit/errors')

beforeEach(() => {
  vi.clearAllMocks()
  resetRateLimit()
  suggestionAllowance.clear()
})

function remaining(count: number) {
  recordRateLimit(
    'tok',
    new Headers({ 'x-ratelimit-remaining': String(count), 'x-ratelimit-reset': '300' }),
  )
}

describe('suggestCommunities', () => {
  it('searches once and returns rows', async () => {
    const result = await suggestCommunities('pic')
    expect(searchSubreddits).toHaveBeenCalledTimes(1)
    expect(searchSubreddits.mock.calls[0]![0]).toBe('pic')
    expect(result).toEqual({
      ok: true,
      data: [expect.objectContaining({ href: '/r/pics', name: 'pics', detail: '33.5M members' })],
    })
  })

  it('trims the text before searching', async () => {
    await suggestCommunities('  pics  ')
    expect(searchSubreddits.mock.calls[0]![0]).toBe('pics')
  })

  it.each([undefined, null, 5, '', '   ', 'a'.repeat(101), { q: 'x' }])(
    'rejects %j without asking Reddit',
    async (input) => {
      const result = await suggestCommunities(input)
      expect(result).toMatchObject({ ok: false, error: { code: 'INVALID' } })
      expect(searchSubreddits).not.toHaveBeenCalled()
    },
  )

  it('accepts 100 characters', async () => {
    expect((await suggestCommunities('a'.repeat(100))).ok).toBe(true)
  })

  it('returns at most 8', async () => {
    searchSubreddits.mockResolvedValueOnce({
      items: Array.from({ length: 15 }, (_, i) => subredditView({ name: `c${i}` })),
      after: null,
      before: null,
    })
    const result = await suggestCommunities('c')
    expect(result.ok && result.data).toHaveLength(8)
  })

  it('leaves people out of the rows', async () => {
    searchSubreddits.mockResolvedValueOnce({
      items: [subredditView({ kind: 'user', name: 'bob', href: '/user/bob' }), subredditView()],
      after: null,
      before: null,
    })
    const result = await suggestCommunities('b')
    expect(result.ok && result.data.map((row) => row.href)).toEqual(['/r/pics'])
  })

  it('gives null detail when the member count is null', async () => {
    searchSubreddits.mockResolvedValueOnce({
      items: [subredditView({ subscribers: null })],
      after: null,
      before: null,
    })
    const result = await suggestCommunities('pics')
    expect(result.ok && result.data[0]!.detail).toBeNull()
  })

  it('turns a Reddit failure into an error result', async () => {
    searchSubreddits.mockRejectedValueOnce(new RedditNotFoundError())
    expect(await suggestCommunities('pics')).toMatchObject({
      ok: false,
      error: { code: 'NOT_FOUND' },
    })
  })

  it('stops one reader after 20 searches a minute, without asking Reddit', async () => {
    for (let index = 0; index < 20; index++) await suggestCommunities('pics')
    const result = await suggestCommunities('pics')
    expect(result).toMatchObject({ ok: false, error: { code: 'RATE_LIMITED' } })
    expect(searchSubreddits).toHaveBeenCalledTimes(20)

    requireAuth.mockResolvedValueOnce({ accessToken: 'other', username: 'reader_two' })
    expect((await suggestCommunities('pics')).ok).toBe(true)
  })

  it('leaves the last of the budget to page loads', async () => {
    remaining(24)
    expect(await suggestCommunities('p')).toMatchObject({
      ok: false,
      error: { code: 'RATE_LIMITED' },
    })
    expect(searchSubreddits).not.toHaveBeenCalled()

    remaining(25)
    expect((await suggestCommunities('p')).ok).toBe(true)
  })
})
