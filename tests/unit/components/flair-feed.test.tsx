import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'
import { postView, subredditView } from '@/tests/helpers/views'

const getFeed = vi.fn()
const getSubreddit = vi.fn(async (name: string) => subredditView({ name }))
vi.mock('@/lib/reddit/reads', () => ({ getFeed, getSubreddit }))
const getWidgetFlairs = vi.fn()
vi.mock('@/lib/reddit/community-panel', () => ({ getWidgetFlairs }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: vi.fn(),
  redirect: vi.fn(),
  unstable_rethrow: vi.fn(),
  usePathname: () => '/r/pics',
  useRouter: () => ({ replace: vi.fn() }),
}))

const { ListingFeed } = await import('@/components/feed/listing-feed')

const F = 'f=flair_name%3A%22Free+Talk%22'

function draw(searchParams: Record<string, string>, name = 'pics') {
  return renderServer(
    ListingFeed({
      base: `/r/${name}`,
      errorTitle: "Couldn't load posts",
      idPrefix: 'listing',
      searchParams: Promise.resolve(searchParams),
      sorts: ['hot', 'new', 'top', 'rising'],
      source: { type: 'subreddit', name },
    }),
  )
}

beforeEach(() => {
  getFeed.mockReset()
  getWidgetFlairs.mockReset()
  getWidgetFlairs.mockResolvedValue([])
  getFeed.mockResolvedValue({ items: [postView()], after: 't3_next', before: null })
})

describe('a community filtered by flair', () => {
  it('reads that flair, names it, and keeps it on every link', async () => {
    const html = await draw({ f: 'flair_name:"Free Talk"', sort: 'new' })
    expect(getFeed.mock.calls[0]![0]).toEqual({
      type: 'subreddit',
      name: 'pics',
      flair: 'Free Talk',
    })
    expect(html).toContain('Posts with flair')
    expect(html).toContain('href="/r/pics"')
    expect(html).toContain(`href="/r/pics?${F}&amp;sort=top&amp;t=week"`)
    expect(html).toContain(`href="/r/pics?${F}&amp;sort=new&amp;after=t3_next&amp;count=25"`)
    expect(html).toContain('Relevance')
    expect(html).not.toContain('Rising')
  })

  it('colors the bar’s chip and a gray post flair from the sidebar’s flairs', async () => {
    const flair = {
      text: 'Highlight',
      parts: [{ kind: 'text' as const, text: 'Highlight' }],
      backgroundColor: null,
      textColor: 'dark' as const,
      filter: 'Highlight',
    }
    getFeed.mockResolvedValue({ items: [{ ...postView(), flair }], after: null, before: null })
    getWidgetFlairs.mockResolvedValue([{ ...flair, backgroundColor: '#ffd635' }])
    const html = await draw({ f: 'flair_name:"Highlight"' })
    expect(html.match(/background-color:#ffd635/g)).toHaveLength(2)
    expect(getWidgetFlairs).toHaveBeenCalledWith('pics', { read: true })
  })

  it('reads no widgets when every flair has its color', async () => {
    await draw({})
    expect(getWidgetFlairs).not.toHaveBeenCalled()
  })

  it('shows a pinned post that matches as a post, not as a highlight', async () => {
    const post = postView()
    getFeed.mockResolvedValue({
      items: [{ ...post, flags: { ...post.flags, stickied: true } }],
      after: null,
      before: null,
    })
    const html = await draw({ f: 'flair_name:"Free Talk"' })
    expect(html).not.toContain('highlights')
    expect(html).toContain('<article')
  })

  it('says so when nothing has the flair, with the way back', async () => {
    getFeed.mockResolvedValue({ items: [], after: null, before: null })
    const html = await draw({ f: 'flair_name:"Free Talk"' })
    expect(html).toContain('No posts with this flair')
    expect(html).toContain('Show all posts')
  })

  it.each([
    ['an unusable f', { f: 'title:"x"' }, 'pics'],
    ['r/popular', { f: 'flair_name:"x"' }, 'popular'],
  ])('ignores %s', async (_, params, name) => {
    const html = await draw(params, name)
    expect(getFeed.mock.calls[0]![0]).toEqual({ type: 'subreddit', name })
    expect(html).not.toContain('Posts with flair')
  })
})
