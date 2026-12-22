import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Every read asks for the session first, as the real ones do. */
const read = vi.fn(async (): Promise<unknown> => ({ items: [], after: null }))
/** Reddit turning the token down, which the client says with this error. */
let rejected: Error | null = null
const gated = async () => {
  if (rejected) throw rejected
  const { requireAuth } = await import('@/lib/auth/session')
  await requireAuth()
  return read()
}
vi.mock('@/lib/reddit/reads', () => ({ getFeed: gated, getMyMultis: gated }))
vi.mock('@/lib/reddit/live', () => ({ getLiveUpdates: gated, getLiveEvent: gated }))
vi.mock('@/lib/reddit/cards', () => ({ getHoverCard: gated }))
vi.mock('@/lib/reddit/people', () => ({
  getSaved: gated,
  getUserListing: gated,
  searchPosts: gated,
  searchSubreddits: gated,
  searchPeople: gated,
}))
vi.mock('@/lib/settings', () => ({ getSettings: async () => ({ blurNsfw: false }) }))
vi.mock('@/components/feed/activity-list', () => ({ ActivityItems: () => null }))
vi.mock('@/components/feed/home-posts', () => ({ HomePosts: () => null }))
vi.mock('@/components/search/search-rows', () => ({}))
vi.mock('@/components/live/live-update-items', () => ({ LiveUpdateItems: () => null }))
vi.mock('@/components/hover-card/hover-card', () => ({ HoverCardBody: () => null }))
const redirect = vi.fn()
vi.mock('next/navigation', () => ({ redirect, unstable_rethrow: vi.fn() }))
// A browser with no session cookies.
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('next/cache', () => ({ io: async () => {} }))

const { RedditAuthError } = await import('@/lib/reddit/errors')
const { loadMoreFeed } = await import('@/app/actions/feed')
const { pollLive } = await import('@/app/actions/live')
const { loadHoverCard } = await import('@/app/actions/hover-card')
const { suggestCommunities } = await import('@/app/actions/search')

const ENDED = {
  ok: false,
  error: { code: 'SIGNED_OUT', message: 'Reddit needs you to sign in again.' },
}

/** Every request a page makes by itself. */
const BY_ITSELF = [
  [
    'feed scroll',
    () =>
      loadMoreFeed({
        source: { type: 'home' },
        sort: 'best',
        t: 'week',
        after: 't3_a',
        count: 25,
        showSubreddit: true,
      }),
  ],
  ['live event poll', () => pollLive({ id: 'abc1234567', before: null, meta: false })],
  ['hover card', () => loadHoverCard({ kind: 'subreddit', name: 'pics' })],
  ['search suggestions', () => suggestCommunities('pics')],
] as const

beforeEach(() => {
  rejected = null
  read.mockClear()
  redirect.mockClear()
})

describe.each(BY_ITSELF)('%s with an ended session', (_, ask) => {
  it('is answered without reading Reddit or leaving the page', async () => {
    expect(await ask()).toEqual(ENDED)
    expect(read).not.toHaveBeenCalled()
    expect(redirect).not.toHaveBeenCalled()
  })

  it('stays on the page when Reddit rejects the token', async () => {
    rejected = new RedditAuthError()
    expect(await ask()).toEqual(ENDED)
    expect(redirect).not.toHaveBeenCalled()
  })
})

describe('requireAuth outside such a request', () => {
  it('still signs out when the session has ended', async () => {
    const { requireAuth } = await import('@/lib/auth/session')
    await requireAuth().catch(() => {})
    expect(redirect).toHaveBeenCalledWith('/api/auth/signout?reason=expired')
  })
})
