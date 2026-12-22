import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PullRequest } from '@/app/actions/pull'

const getThread = vi.fn(async (_request: unknown) => ({ post: {} }))
vi.mock('@/lib/reddit/thread', () => ({ getThread }))
const getFeed = vi.fn(async (..._args: unknown[]) => ({ items: [], after: null, before: null }))
vi.mock('@/lib/reddit/reads', () => ({ getFeed }))
const getSaved = vi.fn(async (..._args: unknown[]) => ({}))
vi.mock('@/lib/reddit/people', () => ({ getSaved, getUserListing: async () => ({}) }))
vi.mock('@/lib/reddit/active', () => ({ getActiveThreads: async () => [] }))
const getUsername = vi.fn(async () => 'me')
vi.mock('@/components/thread/thread-section', () => ({ drawThread: async () => 'thread' }))
vi.mock('@/components/feed/listing-feed', () => ({ drawListing: async () => 'listing' }))
vi.mock('@/components/feed/active-section', () => ({ drawActive: async () => 'active' }))
vi.mock('@/components/feed/saved-list', () => ({ drawSaved: async () => 'saved' }))
const readResults = vi.fn(async () => ({}))
vi.mock('@/components/search/search-results', () => ({
  drawResults: async () => 'search',
  readResults,
}))
vi.mock('@/components/profile/profile-sections', () => ({ drawActivity: async () => 'profile' }))
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }))
vi.mock('@/lib/request-time', () => ({ requestTime: async () => 0 }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({
  getUsername,
  SessionUnavailableError: class extends Error {},
}))

const { RedditAuthError } = await import('@/lib/reddit/errors')
const { loadPulled } = await import('@/app/actions/pull')
const { RedditRateLimitError } = await import('@/lib/reddit/errors')

const listing: Extract<PullRequest, { type: 'listing' }> = {
  type: 'listing',
  source: { type: 'subreddit', name: 'pics' },
  query: { sort: 'new', t: 'day', after: null, before: null, count: 0 },
}

beforeEach(() => {
  getThread.mockClear()
  getFeed.mockClear()
})

describe('loadPulled', () => {
  it('reads the thread once, with the sort and replies its address names', async () => {
    const result = await loadPulled({
      type: 'thread',
      id: 'abc',
      focus: 'def',
      search: { sort: 'new' },
    })
    expect(result).toEqual({ ok: true, data: 'thread' })
    expect(getThread).toHaveBeenCalledExactlyOnceWith({
      id: 'abc',
      focusCommentId: 'def',
      query: { sort: 'new', more: [] },
    })
  })

  it('keeps a comment search, so a pull draws the results again', async () => {
    await loadPulled({ type: 'thread', id: 'abc', focus: null, search: { q: 'fern' } })
    expect(getThread).toHaveBeenCalledExactlyOnceWith({
      id: 'abc',
      focusCommentId: null,
      query: { sort: null, more: [], q: 'fern' },
    })
  })

  it("reads a feed's first page once", async () => {
    expect(await loadPulled(listing)).toEqual({ ok: true, data: 'listing' })
    expect(getFeed).toHaveBeenCalledTimes(1)
  })

  it('answers a refused read with why, and draws nothing', async () => {
    getFeed.mockRejectedValueOnce(new RedditRateLimitError(5))
    expect(await loadPulled(listing)).toMatchObject({
      ok: false,
      error: { code: 'RATE_LIMITED' },
    })
  })

  const query = { sort: 'new', t: 'day', after: null, before: null, count: 0 } as const

  it.each([
    [{ type: 'saved', filter: 'all', query }, 'saved'],
    [{ type: 'search', q: 'cats', tab: 'posts', query }, 'search'],
    [{ type: 'profile', username: 'other', section: 'overview', query }, 'profile'],
    [{ type: 'profile', username: 'me', section: 'saved', query }, 'profile'],
    [{ type: 'active' }, 'active'],
  ] as const)('reads and draws %o', async (request, drawn) => {
    expect(await loadPulled(request)).toEqual({ ok: true, data: drawn })
  })

  it("reads one community's search from that community", async () => {
    const request = { type: 'search', q: 'cats', tab: 'posts', community: 'pics', query } as const
    expect(await loadPulled(request)).toEqual({ ok: true, data: 'search' })
    expect(readResults).toHaveBeenLastCalledWith('cats', 'posts', query, 'pics')
  })

  it("does not draw saved items under someone else's profile", async () => {
    const request = { type: 'profile', username: 'other', section: 'saved', query } as const
    expect(await loadPulled(request)).toMatchObject({ ok: false, error: { code: 'FORBIDDEN' } })
    expect(getSaved).not.toHaveBeenCalled()
  })

  it('answers a session that cannot be read instead of rejecting', async () => {
    getUsername.mockRejectedValueOnce(new Error('no session'))
    const request = { type: 'profile', username: 'me', section: 'saved', query } as const
    expect((await loadPulled(request)).ok).toBe(false)
  })

  it.each([{ type: 'thread', id: 'abc', focus: null, search: {} }, { type: 'active' }] as const)(
    'says the session ended, and stays on the page: %o',
    async (request) => {
      getUsername.mockResolvedValueOnce(null as never)
      expect(await loadPulled(request)).toEqual({
        ok: false,
        error: { code: 'SIGNED_OUT', message: 'Reddit needs you to sign in again.' },
      })
    },
  )

  it('stays on the page when Reddit rejects the session mid-read', async () => {
    getSaved.mockRejectedValueOnce(new RedditAuthError())
    const request = { type: 'saved', filter: 'all', query } as const
    expect(await loadPulled(request)).toMatchObject({ error: { code: 'SIGNED_OUT' } })
  })

  it('turns away a joined feed with a name that is not one, without reading', async () => {
    const source = { type: 'subreddit', name: 'pics+../x' } as const
    expect((await loadPulled({ ...listing, source })).ok).toBe(false)
    expect(getFeed).not.toHaveBeenCalled()
  })

  it('turns away what a page would not ask for, without reading', async () => {
    expect((await loadPulled({ type: 'thread', id: '../x', focus: null, search: {} })).ok).toBe(
      false,
    )
    const addressed = { ...listing, base: 'https://elsewhere' } as PullRequest
    expect((await loadPulled(addressed)).ok).toBe(false)
    expect(getThread).not.toHaveBeenCalled()
    expect(getFeed).not.toHaveBeenCalled()
  })
})
