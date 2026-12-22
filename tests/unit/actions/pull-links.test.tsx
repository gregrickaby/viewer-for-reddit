import type * as Navigation from 'next/navigation'
import { isValidElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PullRequest } from '@/app/actions/pull'
import type { Page, PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { postView, subredditView } from '@/tests/helpers/views'

const page: Page<PostView> = { items: [postView()], after: 't3_next', before: null }
/** Refuses a name that isn't a community's, as the real reads do. */
async function known(name: string) {
  const { joinedSubreddits } = await import('@/lib/reddit/names')
  const { RedditNotFoundError } = await import('@/lib/reddit/errors')
  if (!joinedSubreddits(name)) throw new RedditNotFoundError()
}
const getFeed = vi.fn(async (source: { name?: string }, ..._args: unknown[]) => {
  if (source.name !== undefined) await known(source.name)
  return page
})
vi.mock('@/lib/reddit/reads', () => ({
  getFeed,
  getSubreddit: vi.fn(async (name: string) => {
    await known(name)
    return subredditView({ name })
  }),
  getMyMultis: vi.fn(async () => []),
}))
vi.mock('@/lib/settings', () => ({
  getSettings: async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' }),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: async () => 1_700_000_000_000 }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn() } }))
vi.mock('@/lib/auth/session', () => ({
  getUsername: async () => 'me',
  SessionUnavailableError: class extends Error {},
}))
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed: vi.fn() }))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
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
vi.mock('@/components/thread/thread-section', () => ({ drawThread: vi.fn() }))
vi.mock('@/components/search/search-results', () => ({ drawResults: vi.fn() }))
vi.mock('@/components/profile/profile-sections', () => ({ drawActivity: vi.fn() }))

const { loadPulled } = await import('@/app/actions/pull')
const { default: SubredditPage } = await import('@/app/(app)/r/[subreddit]/page')

/** Every link a drawn feed holds, and every path it hands on to build one. */
function links(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(links)
  if (!isValidElement<Record<string, unknown>>(node)) return []
  return Object.entries(node.props).flatMap(([name, value]) =>
    (name === 'href' || name === 'base') && typeof value === 'string'
      ? [value]
      : links(value as ReactNode),
  )
}

const query = { sort: 'new', t: 'day', after: 't3_here', before: null, count: 50 }
const listing = (source: object, rest: object = {}) =>
  ({ type: 'listing', source, query, ...rest }) as unknown as PullRequest
const community = { type: 'subreddit', name: 'pics' }

async function pulledPaths(request: PullRequest) {
  const result = await loadPulled(request)
  if (!result.ok) return null
  return [...new Set(links(result.data).map((link) => link.split('?')[0]))]
}

const HOSTILE = [
  ['another host', '//elsewhere.test'],
  ['a backslashed host', '/\\elsewhere.test'],
  ['a full address', 'https://elsewhere.test'],
  ['a script', 'javascript:alert(1)'],
  ['another page here', '/about'],
  ['a parent path', '..'],
  ['a climbing path', '../../about'],
] as const

beforeEach(() => {
  getFeed.mockClear()
})

describe('links after a pull', () => {
  it.each([
    [community, {}, '/r/pics'],
    [{ type: 'subreddit', name: 'pics+aww' }, {}, '/r/pics+aww'],
    [{ type: 'home' }, {}, '/home'],
    [{ type: 'multi', owner: 'someone', name: 'birds' }, {}, '/user/someone/m/birds'],
    [{ type: 'multi', owner: 'someone', name: 'birds' }, { mine: true }, '/m/birds'],
  ])('lead back to the feed read: %o', async (source, rest, path) => {
    expect(await pulledPaths(listing(source, rest))).toEqual([path])
  })

  it.each(HOSTILE)('take no address or sorts from the browser: %s', async (_, value) => {
    const sorts = ['hot', 'new']
    for (const sent of [
      { base: value, sorts },
      { base: value },
      { sorts: [value] },
      { mine: value },
    ]) {
      expect(await pulledPaths(listing(community, sent))).toBeNull()
    }
    expect(getFeed).not.toHaveBeenCalled()
  })

  it.each(HOSTILE)('are never built from a name that is %s', async (_, value) => {
    for (const source of [
      { type: 'subreddit', name: value },
      { type: 'multi', owner: value, name: 'birds' },
      { type: 'multi', owner: 'someone', name: value },
    ]) {
      expect(await pulledPaths(listing(source))).toBeNull()
    }
    expect(getFeed).not.toHaveBeenCalled()
  })

  it.each(['sort', 't', 'after', 'before', 'count'])('take no other %s', async (field) => {
    const request = listing(community, { query: { ...query, [field]: 'javascript:alert(1)' } })
    expect(await pulledPaths(request)).toBeNull()
  })

  it('keep only a sort the feed offers', async () => {
    const result = await loadPulled(listing(community, { query: { ...query, sort: 'best' } }))
    expect(result.ok && links(result.data).join(' ')).not.toContain('best')
  })
})

describe('links on the first draw of a community', () => {
  it.each(
    HOSTILE.flatMap(([label, value]) => [
      [label, value],
      [`${label}, encoded`, encodeURIComponent(value)],
    ]),
  )('stay on this site and on the feed: %s', async (_, value) => {
    const html = await renderServer(
      <SubredditPage
        params={Promise.resolve({ subreddit: value })}
        searchParams={Promise.resolve({ sort: value, t: value, after: value, count: value })}
      />,
      { progressiveChunkSize: Infinity },
    )
    for (const [, href] of html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) {
      const url = new URL(href!, 'https://site.test')
      // The page's own links to Reddit are the only ones that may leave.
      expect(['https://site.test', 'https://www.reddit.com']).toContain(url.origin)
      // Sort links stay on the community.
      if (url.searchParams.has('sort')) expect(url.pathname).toMatch(/^\/r\/[\w+-]+$/)
    }
  })
})
