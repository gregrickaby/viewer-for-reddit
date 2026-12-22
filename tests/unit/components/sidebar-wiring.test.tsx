import { readFileSync } from 'node:fs'
import path from 'node:path'
import type * as Navigation from 'next/navigation'
import type * as React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

/* Stands in for React's per-request `cache`, which does nothing outside a server render. */
const requestCache = vi.hoisted(() => new Map<unknown, Map<string, unknown>>())
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof React>()),
  cache:
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A): R => {
      const seen = requestCache.get(fn) ?? new Map<string, unknown>()
      requestCache.set(fn, seen)
      const key = JSON.stringify(args)
      if (!seen.has(key)) seen.set(key, fn(...args))
      return seen.get(key) as R
    },
}))

function fixture(name: string): unknown {
  const file = path.join(process.cwd(), 'tests/fixtures/reddit/sidebar', `${name}.json`)
  return JSON.parse(readFileSync(file, 'utf8'))
}

const redditFetch = vi.fn<(path: string) => Promise<unknown>>()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/r/ferngrowers',
}))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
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
vi.mock('@/components/thread/thread-section', () => ({
  ThreadSection: () => <p>The post itself</p>,
  ThreadSkeleton: () => null,
}))

const { default: SubredditPage } = await import('@/app/(app)/r/[subreddit]/page')
const { default: PostPage } =
  await import('@/app/(app)/r/[subreddit]/comments/[id]/[[...rest]]/page')
const { default: PostOverPage } =
  await import('@/app/(app)/@post/(.)r/[subreddit]/comments/[id]/[[...rest]]/page')
const { clearCommunityPanels } = await import('@/lib/reddit/community-panel')
const { RedditApiError, RedditForbiddenError } = await import('@/lib/reddit/errors')

const PANEL = 'aria-label="Community information"'
const COLUMNS = 'data-page-columns'

afterEach(() => {
  clearCommunityPanels()
  requestCache.clear()
  redditFetch.mockReset()
})

function answer(fail: Partial<Record<'about' | 'rules' | 'widgets', Error>> = {}) {
  redditFetch.mockImplementation(async (url) => {
    const part = url.endsWith('/about/rules')
      ? 'rules'
      : url.endsWith('/api/widgets')
        ? 'widgets'
        : url.endsWith('/about')
          ? 'about'
          : null
    if (!part) return { kind: 'Listing', data: { after: null, before: null, children: [] } }
    const error = fail[part]
    if (error) throw error
    return fixture(part)
  })
}

const show = (node: React.ReactNode) => renderServer(node, { progressiveChunkSize: Infinity })

const community = (subreddit = 'ferngrowers') =>
  show(<SubredditPage params={Promise.resolve({ subreddit })} searchParams={Promise.resolve({})} />)

const postProps = {
  params: Promise.resolve({ subreddit: 'ferngrowers', id: 'abc', rest: ['a_post'] }),
  searchParams: Promise.resolve({}),
}

const paths = () => redditFetch.mock.calls.map(([url]) => url).toSorted()

describe('the community sidebar on pages', () => {
  it.each([
    ['a community', () => community()],
    ['a post', () => show(<PostPage {...postProps} />)],
    ['a post over a page', () => show(<PostOverPage {...postProps} />)],
  ])('sits beside %s', async (_, render) => {
    answer()
    const out = await render()
    expect(out).toContain(COLUMNS)
    expect(out).toContain(PANEL)
    expect(out.match(/<aside/g)).toHaveLength(1)
  })

  it.each(['popular', 'all', 'ferns+mosses'])('is not beside %s', async (name) => {
    answer()
    const out = await community(name)
    expect(out).not.toContain(COLUMNS)
    expect(paths().filter((url) => /about|widgets/.test(url))).toEqual([])
  })

  it.each([
    ['refused', new RedditForbiddenError('private')],
    ['failed', new RedditApiError('Reddit is down', 500)],
  ])('keeps the post page when its read is %s', async (_, error) => {
    answer({ about: error })
    const out = await show(<PostPage {...postProps} />)
    expect(out).toContain('The post itself')
    expect(out).not.toContain(PANEL)
  })

  it('keeps the feed when the sidebar fails', async () => {
    answer({ about: new RedditApiError('Reddit is down', 500) })
    const out = await community()
    expect(out).toContain('Nothing here yet')
    expect(out).not.toContain(PANEL)
  })

  it('keeps the rest of the sidebar when widgets are forbidden', async () => {
    answer({ widgets: new RedditForbiddenError('unknown') })
    const out = await community()
    expect(out).toContain(PANEL)
    expect(out).toContain('Be kind')
  })

  it('adds the rules and widgets to a community page, sharing its about read', async () => {
    answer({ widgets: new RedditForbiddenError('unknown') })
    await community()
    expect(paths()).toEqual([
      '/api/multi/mine',
      '/r/ferngrowers/about',
      '/r/ferngrowers/about/rules',
      '/r/ferngrowers/api/widgets',
      '/r/ferngrowers/hot',
    ])
    redditFetch.mockClear()
    requestCache.clear()
    await community()
    // The about is kept for this reader. This fake's custom feeds fail, so they are read again.
    expect(paths()).toEqual(['/api/multi/mine', '/r/ferngrowers/hot'])
  })

  it('costs a post page three reads at first, and none once saved', async () => {
    answer({ widgets: new RedditForbiddenError('unknown') })
    await show(<PostPage {...postProps} />)
    expect(paths()).toEqual([
      '/r/ferngrowers/about',
      '/r/ferngrowers/about/rules',
      '/r/ferngrowers/api/widgets',
    ])
    redditFetch.mockClear()
    requestCache.clear()
    await show(<PostPage {...postProps} />)
    expect(paths()).toEqual([])
  })
})
