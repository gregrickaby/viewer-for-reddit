import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'
import { postView } from '@/tests/helpers/views'

const found = async () => ({
  items: [{ kind: 'post', post: postView() }],
  after: 't3_next',
  before: null,
})
const searchCommunityPosts = vi.fn(found)
const searchPosts = vi.fn(found)
const searchAll = vi.fn(async () => ({ communities: [], posts: await found() }))
vi.mock('@/lib/reddit/people', () => ({
  searchAll,
  searchCommunityPosts,
  searchPosts,
  searchPeople: vi.fn(found),
  searchPeoplePreview: vi.fn(async () => []),
  searchSubreddits: vi.fn(found),
}))
vi.mock('@/lib/reddit/reads', () => ({ getMyMultis: vi.fn() }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }))
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed: vi.fn() }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
  usePathname: () => '/search',
  useRouter: () => ({ replace: vi.fn() }),
}))

const { SearchResults } = await import('@/components/search/search-results')

function draw(params: Record<string, string>, community?: string) {
  return renderServer(
    <SearchResults community={community} searchParams={Promise.resolve(params)} />,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('a search address with a sort and a time', () => {
  it('passes them to the search, shows them, and keeps them on Next', async () => {
    const html = await draw({ q: 'ferns', sort: 'new', t: 'month' }, 'pics')
    expect(searchCommunityPosts).toHaveBeenCalledWith(
      'pics',
      'ferns',
      expect.objectContaining({ sort: 'new', t: 'month' }),
    )
    expect(searchCommunityPosts).toHaveBeenCalledTimes(1)
    expect(html).toContain('Sort by: New')
    expect(html).toContain('Sort by: This Month')
    expect(html).toContain(
      'href="/r/pics/search?q=ferns&amp;sort=new&amp;t=month&amp;after=t3_next&amp;count=25"',
    )
  })

  it('keeps them on the tabs', async () => {
    const html = await draw({ q: 'ferns', sort: 'comments', t: 'year' })
    expect(html).toContain(
      'href="/search?q=ferns&amp;tab=communities&amp;sort=comments&amp;t=year"',
    )
  })

  it('ignores values that aren’t ones, and writes none for the defaults', async () => {
    const html = await draw({ q: 'ferns', sort: 'rising', t: 'decade' })
    expect(searchAll).toHaveBeenCalledWith(
      'ferns',
      expect.objectContaining({ sort: 'relevance', t: 'all' }),
    )
    expect(html).toContain('Sort by: Relevance')
    expect(html).toContain('href="/search?q=ferns&amp;tab=posts"')
  })
})

describe('the search sort menu', () => {
  /** The rows' addresses of the menu that lists `label`. */
  const rows = (html: string, label: string) =>
    [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(?:<[^>]*>)*([^<]+)/g)]
      .filter(([, , text]) => text === label)
      .map(([, href]) => href!.replaceAll('&amp;', '&'))

  it('keeps the query, a flair search included, and the time when a sort is chosen', async () => {
    const html = await draw({ q: 'flair_name:"Free Talk"', t: 'week' }, 'pics')
    const [address] = rows(html, 'New')
    const url = new URL(address!, 'https://example.com')
    expect(url.pathname).toBe('/r/pics/search')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: 'flair_name:"Free Talk"',
      sort: 'new',
      t: 'week',
    })
  })

  it('keeps the query, tab and sort when a time is chosen', async () => {
    const html = await draw({ q: 'ferns', tab: 'posts', sort: 'top' })
    expect(rows(html, 'This Year')).toEqual(['/search?q=ferns&tab=posts&sort=top&t=year'])
  })
})
