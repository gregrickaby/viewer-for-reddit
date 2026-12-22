import type * as Navigation from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

type Reply = unknown

const world = {
  about: undefined as Reply,
  feed: undefined as Reply,
  multis: [] as Reply,
  feedView: 'card' as 'card' | 'compact',
}

const redditFetch = vi.fn(async (path: string, _options?: unknown): Promise<unknown> => {
  const reply = path.endsWith('/about')
    ? world.about
    : path === '/api/multi/mine'
      ? world.multis
      : world.feed
  if (reply instanceof Error) throw reply
  return reply
})
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({
    theme: 'system',
    blurNsfw: false,
    feedView: world.feedView,
  })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'bob' })),
  getUsername: vi.fn(async () => 'bob'),
  SessionUnavailableError: class extends Error {},
}))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))
vi.mock('@/app/actions/things', () => ({
  vote: vi.fn(),
  setSaved: vi.fn(),
  setHidden: vi.fn(),
  setFollowed: vi.fn(),
  report: vi.fn(),
  copyMarkdown: vi.fn(),
}))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { default: SubredditPage } = await import('@/app/(app)/r/[subreddit]/page')
const { RedditApiError, RedditForbiddenError } = await import('@/lib/reddit/errors')

const render = async () =>
  (
    await renderServer(
      <SubredditPage
        params={Promise.resolve({ subreddit: 'reactjs' })}
        searchParams={Promise.resolve({})}
      />,
      { progressiveChunkSize: Infinity },
    )
  ).replaceAll('<!-- -->', '')

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  world.about = new RedditApiError('Reddit is down', 500)
  world.feed = { kind: 'Listing', data: { after: null, before: null, children: [] } }
})

describe('a community that cannot be shown', () => {
  it.each([
    ['private', 'Private'],
    ['banned', 'Banned'],
    ['quarantined', 'Quarantined'],
    ['gold_only', 'Premium only'],
  ] as const)(
    'keeps the %s header with its reason, and no Join, sort or view menu',
    async (reason, word) => {
      world.about = world.feed = new RedditForbiddenError(reason)
      const out = await render()

      expect(out).toMatch(/<h1[^>]*>r\/reactjs<\/h1>/)
      expect(out).toMatch(new RegExp(`</svg>(?:<[^>]+>)?${word}<`))
      expect(out).not.toMatch(/>(Join|\+ Multi)</)
      expect(out).not.toContain('listing-sort')
      expect(out).not.toContain('listing-view')
      expect(out.includes('Open on Reddit')).toBe(reason === 'quarantined')
    },
  )

  it('gives an unknown refusal the same header with no reason', async () => {
    world.about = world.feed = new RedditForbiddenError('unknown')
    const out = await render()

    expect(out).toMatch(/<h1[^>]*>r\/reactjs<\/h1>/)
    expect(out).toContain('Reddit won&#x27;t show this')
    expect(out).not.toContain('listing-sort')
    expect(out).not.toContain('<p class="meta">')
  })

  it('keeps the sort menu when the posts are empty and the header fails', async () => {
    const out = await render()

    expect(out).toContain('listing-sort')
  })
})
