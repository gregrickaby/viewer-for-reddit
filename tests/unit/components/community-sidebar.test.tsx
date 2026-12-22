import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

function fixture(name: string): unknown {
  const file = path.join(process.cwd(), 'tests/fixtures/reddit/sidebar', `${name}.json`)
  return JSON.parse(readFileSync(file, 'utf8'))
}

const redditFetch = vi.fn<(path: string) => Promise<unknown>>()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))
vi.mock('@/lib/settings', () => ({ getSettings: vi.fn(async () => ({ blurNsfw: false })) }))
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'bob' })),
}))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))

const { SubredditSidebar } = await import('@/components/subreddit/subreddit-sidebar')
const { clearCommunityPanels } = await import('@/lib/reddit/community-panel')
const { RedditForbiddenError, RedditNotFoundError } = await import('@/lib/reddit/errors')

afterEach(() => {
  clearCommunityPanels()
  redditFetch.mockReset()
})

function answer(widgets: unknown = fixture('widgets')) {
  redditFetch.mockImplementation(async (url) => {
    if (url.endsWith('/about/rules')) return fixture('rules')
    if (url.endsWith('/api/widgets')) {
      if (widgets instanceof Error) throw widgets
      return widgets
    }
    if (url === '/subreddits/mine/subscriber') {
      const about = fixture('about') as { data: object }
      const joined = { ...about.data, display_name: 'mossgrowers' }
      return { kind: 'Listing', data: { children: [{ kind: 't5', data: joined }] } }
    }
    return fixture('about')
  })
}

function render(subreddit = 'ferngrowers') {
  return renderServer(<SubredditSidebar params={Promise.resolve({ subreddit })} />, {
    progressiveChunkSize: Infinity,
  })
}

describe('a community’s sidebar', () => {
  it('has Join forms that post before the app scripts load, saying what the reader joined', async () => {
    answer()
    const out = await render()
    expect(out).toContain('aria-label="Community information"')
    expect(out).toContain('aria-label="Joined r/ferngrowers"')
    expect(out).toContain('aria-label="Joined r/mossgrowers"')
    expect(out).toContain('aria-label="Join r/lichenfans"')
    expect(out).toContain('aria-label="Follow u/fern_keeper"')
    expect(out).toContain('<details')
    expect(out).not.toMatch(/javascript:alert|<script>alert/)
  })

  it('drops the boxes, and says nothing, when widgets are forbidden', async () => {
    answer(new RedditForbiddenError('unknown'))
    const out = await render()
    expect(out).toContain('Be kind')
    expect(out).not.toContain('Community bookmarks')
    expect(out).not.toMatch(/sign in|log in|couldn/i)
    expect(redditFetch.mock.calls.map(([url]) => url)).not.toContain('/subreddits/mine/subscriber')
  })

  it.each([
    ['missing', new RedditNotFoundError()],
    ['private', new RedditForbiddenError('private')],
    ['unreadable', new Error('boom')],
  ])('is empty for a %s community', async (_, error) => {
    redditFetch.mockRejectedValue(error)
    expect(await render()).not.toContain('Community information')
  })

  it.each(['popular', 'ferns+mosses', '..%2Fapi'])('reads nothing for %s', async (name) => {
    answer()
    expect(await render(name)).not.toContain('Community information')
    expect(redditFetch).not.toHaveBeenCalled()
  })
})
