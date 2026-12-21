import type * as Navigation from 'next/navigation'
import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

const redditFetch = vi.fn(async (path: string): Promise<unknown> => {
  if (path.endsWith('/about')) throw new Error('Reddit is down')
  return path === '/api/multi/mine' ? [] : { kind: 'Listing', data: { children: [] } }
})
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({
    theme: 'system',
    blurNsfw: false,
    feedView: 'card',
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

describe('a community page', () => {
  it('has the header and toolbar share one details read', async () => {
    const out = await renderServer(
      <SubredditPage
        params={Promise.resolve({ subreddit: 'ReactJS' })}
        searchParams={Promise.resolve({})}
      />,
      { progressiveChunkSize: Infinity },
    )
    const about = redditFetch.mock.calls.filter(([path]) => path.endsWith('/about'))
    expect(about.map(([path]) => path)).toEqual(['/r/ReactJS/about'])
    expect(out).toContain('listing-sort')
  })
})
