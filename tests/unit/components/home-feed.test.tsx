import type * as Navigation from 'next/navigation'
import { isValidElement, Suspense, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { FeedSkeleton } from '@/components/design/feed-skeleton'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import type { Page, PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { postView } from '@/tests/helpers/views'

const state = {
  page: { items: [] as PostView[], after: null as string | null, before: null as string | null },
  error: null as unknown,
  blurNsfw: false,
  feedView: 'card' as 'card' | 'compact',
}
const getFeed = vi.fn(async (..._args: unknown[]): Promise<Page<PostView>> => {
  if (state.error) throw state.error
  return state.page
})
vi.mock('@/lib/reddit/reads', () => ({ getFeed }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({
    theme: 'system',
    blurNsfw: state.blurNsfw,
    feedView: state.feedView,
  })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
vi.mock('@/app/actions/things', () => ({
  vote: vi.fn(),
  setSaved: vi.fn(),
  setHidden: vi.fn(),
  setFollowed: vi.fn(),
  report: vi.fn(),
  copyMarkdown: vi.fn(),
}))
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed: vi.fn() }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { HomeFeed } = await import('@/components/feed/home-feed')
const { RedditForbiddenError } = await import('@/lib/reddit/errors')

beforeEach(() => {
  state.page = { items: [], after: null, before: null }
  state.error = null
  state.blurNsfw = false
  state.feedView = 'card'
  getFeed.mockClear()
})

const show = (params: Record<string, string> = {}, heading?: string) =>
  renderServer(
    <HomeFeed
      base="/home"
      heading={heading}
      idPrefix="home"
      searchParams={Promise.resolve(params)}
    />,
    { progressiveChunkSize: Infinity },
  )

/** Every element in a tree, in order, for the parts a string render can't show. */
function elements(node: ReactNode, found: ReactElement<Record<string, unknown>>[] = []) {
  if (Array.isArray(node)) node.forEach((child) => elements(child, found))
  else if (isValidElement<Record<string, unknown>>(node)) {
    found.push(node)
    elements(node.props.children as ReactNode, found)
    for (const prop of ['fallback']) elements(node.props[prop] as ReactNode, found)
  }
  return found
}

describe('HomeFeed', () => {
  it('shows the posts as cards under the sort and View menus, with a heading for screen readers', async () => {
    state.page = {
      items: [postView({ title: 'First post' }), postView({ id: 'def', fullname: 't3_def' })],
      after: null,
      before: null,
    }
    const out = await show({}, 'Home')
    expect(out).toContain('<h1 class="visually-hidden">Home</h1>')
    expect(out).toMatch(/<button[^>]*aria-label="Sort by: Best"/)
    expect(out).toMatch(/<button[^>]*aria-label="View: Card"/)
    expect(out.match(/<article/g)).toHaveLength(2)
    expect(out).toMatch(/<li [^>]*data-fullname="t3_def"/)
    expect(getFeed).toHaveBeenCalledWith(
      { type: 'home' },
      expect.objectContaining({ sort: 'best' }),
      { communityDetail: true },
    )
  })

  it('has no heading unless the page asks for one', async () => {
    expect(await show()).not.toContain('<h1')
  })

  it('draws compact rows in the compact view', async () => {
    state.feedView = 'compact'
    state.page = { items: [postView()], after: null, before: null }
    expect(await show()).toContain('data-thumbnail')
  })

  it('says the end is reached on a feed with one page', async () => {
    state.page = { items: [postView()], after: null, before: null }
    const out = await show()
    expect(out).toContain('reached the end')
    expect(out).not.toContain('rel="next"')
  })

  it('leaves later pages to the island and Next to readers without script', async () => {
    state.page = { items: [postView()], after: 't3_next', before: null }
    const out = await show({ sort: 'top', t: 'day' })
    expect(out).toContain('<noscript><nav')
    expect(out).toMatch(/<a [^>]*href="\/home\?sort=top&amp;t=day&amp;after=t3_next&amp;count=25"/)
    expect(out).not.toContain('rel="prev"')
    expect(out).not.toContain('reached the end')
  })

  it('keeps Previous in view and puts only Next behind noscript', async () => {
    state.page = { items: [postView()], after: 't3_next', before: 't3_abc' }
    const out = await show({ after: 't3_x', count: '50' })
    expect(out).toMatch(/<a [^>]*href="\/home\?before=t3_abc&amp;count=51"[^>]*rel="prev"/)
    expect(out).toContain('<noscript><a')
    expect(out).not.toContain('<noscript><nav')
  })

  it('offers Previous on the last page', async () => {
    state.page = { items: [postView()], after: null, before: 't3_abc' }
    const out = await show({ after: 't3_x', count: '50' })
    expect(out).toContain('rel="prev"')
    expect(out).not.toContain('rel="next"')
    expect(out).toContain('reached the end')
  })

  it('says so when a feed is empty, and points a later empty page back to the first', async () => {
    expect(await show()).toContain('There are no posts to show for this sort.')
    const later = await show({ sort: 'new', after: 't3_x', count: '50' })
    expect(later).toMatch(/<a [^>]*href="\/home\?sort=new"[^>]*rel="prev"/)
  })

  it('moves on from an empty page that still has a cursor, instead of stopping at the empty message', async () => {
    state.page = { items: [], after: 't3_next', before: null }
    const out = await show({ after: 't3_x', count: '50' })
    expect(out).not.toContain('Nothing here yet')
    expect(out).not.toContain('data-feed-empty')
    expect(out).toContain('<noscript><a')
    expect(out).toMatch(/<a [^>]*href="\/home\?after=t3_next&amp;count=75"/)
    expect(out).toMatch(/<a [^>]*href="\/home"[^>]*rel="prev"/)
    expect(out).not.toContain('reached the end')
  })

  it('marks the empty message so a restore onto it does not wait', async () => {
    const out = await show()
    expect(out).toMatch(/<div data-feed-empty="true">.*Nothing here yet/)
    expect(out).not.toContain('reached the end')
  })

  it('answers a forbidden read with its reason and keeps the menus', async () => {
    state.error = new RedditForbiddenError('private')
    const out = await show()
    expect(out).toContain('This community is private')
    expect(out).toMatch(/<button[^>]*aria-label="Sort by: Best"/)
  })

  it('names the sort menus for the page they are on', async () => {
    state.page = { items: [postView()], after: null, before: null }
    expect(await show({ sort: 'top' })).toMatch(/<dialog[^>]*id="home-range"/)
  })

  it('restarts the island when the blur or view setting changes, and asks for the home source', async () => {
    state.page = { items: [postView()], after: 't3_x', before: null }
    const island = async () => {
      const root = HomeFeed({ base: '/home', idPrefix: 'home', searchParams: Promise.resolve({}) })
      const body = elements(root).find(
        (node) => typeof node.type === 'function' && node.props.base,
      )!
      const posts = elements(
        await (body.type as (props: unknown) => Promise<ReactNode>)(body.props),
      )
      const holder = posts.find(
        (node) => typeof node.type === 'function' && node.props.blurNsfw !== undefined,
      )!
      const section = elements(
        await (holder.type as (props: unknown) => Promise<ReactNode>)(holder.props),
      )
      return section.find((node) => node.type === InfiniteFeed)!
    }
    const base = await island()
    expect(base.props.request).toMatchObject({ source: { type: 'home' }, after: 't3_x', count: 25 })
    state.blurNsfw = true
    const blurred = await island()
    state.feedView = 'compact'
    const compact = await island()
    expect(new Set([base.key, blurred.key, compact.key]).size).toBe(3)
  })

  it("waits behind a skeleton shaped like the reader's view", async () => {
    state.feedView = 'compact'
    const root = HomeFeed({ base: '/home', idPrefix: 'home', searchParams: Promise.resolve({}) })
    const body = elements(root).find((node) => typeof node.type === 'function' && node.props.base)!
    const inner = elements(await (body.type as (props: unknown) => Promise<ReactNode>)(body.props))
    const suspense = inner.find((node) => node.type === Suspense)!
    const skeleton = suspense.props.fallback as ReactElement<{ view: string }>
    expect(skeleton.type).toBe(FeedSkeleton)
    expect(skeleton.props.view).toBe('compact')
  })
})
