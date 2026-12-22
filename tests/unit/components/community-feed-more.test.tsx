import type * as Navigation from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Page, PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { postView, subredditView } from '@/tests/helpers/views'

const state = {
  page: {
    items: [] as PostView[],
    after: 't3_next' as string | null,
    before: null as string | null,
  },
}
const getFeed = vi.fn(async (..._args: unknown[]): Promise<Page<PostView>> => state.page)
vi.mock('@/lib/reddit/reads', () => ({
  getFeed,
  getSubreddit: vi.fn(async () => subredditView({ name: 'pics' })),
  getMyMultis: vi.fn(async () => []),
}))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/auth/session', () => ({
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
// The island is a stand-in that prints the request the page gave it.
vi.mock('@/components/islands/infinite-feed', () => ({
  InfiniteFeed: ({ request }: { request: unknown }) => (
    <script data-request="" type="application/json">
      {JSON.stringify(request)}
    </script>
  ),
}))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { default: SubredditPage } = await import('@/app/(app)/r/[subreddit]/page')
const { loadMoreFeed } = await import('@/app/actions/feed')

const posts = [postView({ id: 'aaa', fullname: 't3_aaa', author: 'fernfan' })]

/** The request the page handed the infinite feed, as the island would send it. */
async function requestOf(subreddit: string) {
  const out = await renderServer(
    <SubredditPage params={Promise.resolve({ subreddit })} searchParams={Promise.resolve({})} />,
    { progressiveChunkSize: Infinity },
  )
  const json = out.match(/<script data-request="" type="application\/json">([^<]*)<\/script>/)?.[1]
  expect(json, 'the infinite feed on the page').toBeTruthy()
  return JSON.parse(json!.replaceAll('&quot;', '"')) as unknown
}

async function nextPage(request: unknown) {
  // A post the first page didn't show: one it did is left out.
  state.page = {
    ...state.page,
    items: [postView({ id: 'bbb', fullname: 't3_bbb', author: 'fernfan' })],
  }
  const result = await loadMoreFeed(request)
  if (!result.ok) throw new Error('expected the next page')
  return renderServer(<>{result.data.items}</>)
}

beforeEach(() => {
  getFeed.mockClear()
  state.page = { items: posts, after: 't3_next', before: null }
})

describe('the request a community page hands the infinite feed', () => {
  it('draws later pages with author bylines and without asking for each post community', async () => {
    const request = await requestOf('pics')
    getFeed.mockClear()

    const out = await nextPage(request)

    expect(out).toContain('href="/user/fernfan"')
    expect(out).not.toContain('href="/r/pics"')
    expect(getFeed).toHaveBeenCalledWith({ type: 'subreddit', name: 'pics' }, expect.anything(), {
      communityDetail: false,
    })
  })

  it('keeps the community on later pages of Popular, and asks for its look', async () => {
    const request = await requestOf('popular')
    getFeed.mockClear()

    const out = await nextPage(request)

    expect(out).toContain('href="/r/pics"')
    expect(getFeed).toHaveBeenCalledWith(
      { type: 'subreddit', name: 'popular' },
      expect.anything(),
      { communityDetail: true },
    )
  })

  it('does not ask for each post community on the first page of a community either', async () => {
    await requestOf('pics')

    expect(getFeed).toHaveBeenCalledWith({ type: 'subreddit', name: 'pics' }, expect.anything(), {
      communityDetail: false,
    })
  })
})

describe('pinned posts of a community', () => {
  const pinned = postView({
    id: 'ppp',
    fullname: 't3_ppp',
    title: 'Pinned fern',
    flags: { nsfw: false, spoiler: false, stickied: true, locked: false, archived: false },
  })
  const page = (query: Record<string, string>) =>
    renderServer(
      <SubredditPage
        params={Promise.resolve({ subreddit: 'pics' })}
        searchParams={Promise.resolve(query)}
      />,
      { progressiveChunkSize: Infinity },
    )

  it('go to the highlights on the first page and stay cards on a later one, never both', async () => {
    state.page = { items: [pinned, ...posts], after: null, before: null }

    const first = await page({})
    expect(first).toContain('Community highlights')
    expect(first.match(/Pinned fern/g)).toHaveLength(1)

    const later = await page({ after: 't3_x', count: '25' })
    expect(later).not.toContain('Community highlights')
    expect(later.match(/Pinned fern/g)).toHaveLength(1)
    expect(later).toMatch(/<article[^>]*>/)
  })

  it('lose no pinned post when the page is reached with Previous, and show it as a card', async () => {
    state.page = { items: [pinned, ...posts], after: 't3_next', before: 't3_prev' }

    const out = await page({ before: 't3_y', count: '51' })

    expect(out).not.toContain('Community highlights')
    expect(out.match(/Pinned fern/g)).toHaveLength(1)
    expect(out.match(/<article/g)).toHaveLength(2)
  })

  it('show the highlights alone when every post is pinned and there is no next page', async () => {
    state.page = { items: [pinned], after: null, before: null }

    const out = await page({})

    expect(out).toContain('Community highlights')
    expect(out).not.toContain('Nothing here yet')
  })

  it('show only the comment count of a pinned post whose score is hidden', async () => {
    state.page = {
      items: [{ ...pinned, hideScore: true, numComments: 7 }],
      after: null,
      before: null,
    }

    const out = await page({})

    expect(out).toContain('7 comments')
    expect(out).not.toMatch(/votes?\b/)
  })
})
