import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { postView } from '@/tests/helpers/views'

interface Page {
  items: PostView[]
  after: string | null
  before: null
}
const getFeed = vi.fn<(source: unknown, query: unknown) => Promise<Page>>()
const getMyMultis = vi.fn(async () => [])
vi.mock('@/lib/reddit/reads', () => ({ getFeed, getMyMultis }))

const getSettings =
  vi.fn<() => Promise<{ theme: string; blurNsfw: boolean; feedView: 'card' | 'compact' }>>()
vi.mock('@/lib/settings', () => ({ getSettings }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({ SessionUnavailableError: class extends Error {} }))

const { loadMoreFeed } = await import('@/app/actions/feed')

const settings = { theme: 'system', blurNsfw: false, feedView: 'card' as 'card' | 'compact' }

beforeEach(() => {
  vi.clearAllMocks()
  getFeed.mockReset()
  getSettings.mockResolvedValue(settings)
})

type Source = { type: 'subreddit'; name: string } | { type: 'multi'; owner: string; name: string }

async function nextPage(source: Source) {
  const result = await loadMoreFeed({
    source,
    sort: 'hot',
    t: 'week',
    after: 't3_a',
    count: 25,
    showSubreddit: true,
  })
  if (!result.ok) throw new Error('expected the next page')
  return renderServer(<>{result.data.items}</>)
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The post's title as a link to the post, whatever order the link's attributes come in. */
const titleLink = (post: PostView) =>
  new RegExp(`<a [^>]*href="${escape(post.permalink)}"[^>]*>\\s*${escape(post.title)}\\s*</a>`)

/** How many controls on the page a reader knows by `name`. */
const named = (out: string, name: string) =>
  (out.match(new RegExp(`aria-label="${name}"`, 'g')) ?? []).length

const posts = [
  postView({ id: 'aaa', fullname: 't3_aaa', title: 'First fern' }),
  postView({ id: 'bbb', fullname: 't3_bbb', title: 'Second fern' }),
]

/** The old card is an article named by its title; the new card has Share and More instead. */
const oldCards = (out: string) =>
  posts.every((post) => out.includes(`aria-labelledby="post-${post.id}-title"`))

function expectNewCards(out: string) {
  for (const post of posts) expect(out).toMatch(titleLink(post))
  expect(named(out, 'Share')).toBe(posts.length)
  expect(named(out, 'More')).toBe(posts.length)
  expect(oldCards(out)).toBe(false)
}

function expectOldCards(out: string) {
  for (const post of posts) expect(out).toMatch(titleLink(post))
  expect(oldCards(out)).toBe(true)
  expect(named(out, 'Share')).toBe(0)
  expect(named(out, 'More')).toBe(0)
}

const listing = { items: posts, after: 't3_bbb', before: null }

describe.each(['popular', 'all', 'Popular', 'ALL'])('loadMoreFeed for r/%s', (name) => {
  it('draws each post as the Home card and asks for the community detail it needs', async () => {
    getFeed.mockResolvedValue(listing)
    const out = await nextPage({ type: 'subreddit', name })

    expectNewCards(out)
    expect(getFeed).toHaveBeenCalledWith({ type: 'subreddit', name }, expect.anything(), {
      communityDetail: true,
    })
  })
})

describe('loadMoreFeed for a multi', () => {
  it('draws each post as the Home card and asks for the community detail it needs', async () => {
    getFeed.mockResolvedValue(listing)
    const source = { type: 'multi' as const, owner: 'alice', name: 'one' }
    const out = await nextPage(source)

    expectNewCards(out)
    expect(getFeed).toHaveBeenCalledWith(source, expect.anything(), { communityDetail: true })
  })
})

describe('loadMoreFeed for r/reactjs', () => {
  it('shows the posts as the new cards', async () => {
    getFeed.mockResolvedValue(listing)
    expectNewCards(await nextPage({ type: 'subreddit', name: 'reactjs' }))
  })
})

describe('loadMoreFeed for r/reactjs+webdev', () => {
  it('still draws each post as the old card', async () => {
    getFeed.mockResolvedValue(listing)
    expectOldCards(await nextPage({ type: 'subreddit', name: 'reactjs+webdev' }))
  })
})
