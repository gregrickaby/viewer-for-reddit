import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Settings from '@/lib/settings'
import type { PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { postView } from '@/tests/helpers/views'

const state = {
  posts: [] as PostView[],
  error: null as unknown,
  settings: { blurNsfw: false, feedView: 'card' as 'card' | 'compact' },
}
const getActiveThreads = vi.fn<(now: number) => Promise<PostView[]>>(async () => {
  if (state.error) throw state.error
  return state.posts
})
vi.mock('@/lib/reddit/active', () => ({ getActiveThreads }))
vi.mock('@/lib/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof Settings>()),
  getSettings: vi.fn(async () => state.settings),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_003_600_000) }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
  unstable_rethrow: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}))

const { ActiveSection } = await import('@/components/feed/active-section')
const activePage = await import('@/app/(app)/active/page')
const errors = await import('@/lib/reddit/errors')

beforeEach(() => {
  state.posts = [postView({ id: 'g1', title: 'Game Thread: A @ B' })]
  state.error = null
  state.settings = { blurNsfw: false, feedView: 'card' }
})

describe('ActiveSection', () => {
  it('lists the threads, with their communities', async () => {
    const out = await renderServer(<ActiveSection />)
    expect(out).toContain('Game Thread: A @ B')
    expect(out).toContain('aria-label="Active threads"')
    expect(getActiveThreads).toHaveBeenCalledWith(1_700_003_600_000)
  })

  it('says so when nothing is busy', async () => {
    state.posts = []
    expect(await renderServer(<ActiveSection />)).toContain('Nothing busy right now')
  })

  it('shows a forbidden search as a panel, and rethrows anything else', async () => {
    state.error = new errors.RedditForbiddenError('private')
    expect(await renderServer(<ActiveSection />)).toContain('This community is private')
    state.error = new errors.RedditApiError('boom', 500)
    await expect(renderServer(<ActiveSection />)).rejects.toThrow('boom')
  })
})

describe('active page', () => {
  it('has a title and renders the section', async () => {
    const out = await renderServer(activePage.default())
    expect(out).toContain('Active threads</h1>')
    expect(out).toContain('Game Thread: A @ B')
    expect(activePage.metadata.title).toBe('Active threads')
  })

  it('names the intro, links back home, and has one feed view menu', async () => {
    const out = await renderServer(activePage.default())
    expect(out).toContain(
      'The busiest game, match, and daily threads of the last 12 hours. Open one and sort by New to see comments as they arrive.',
    )
    expect(out).toMatch(/<a[^>]*href="\/home"/)
    expect(out).toContain('<h1')
    expect(out).toContain('View')
  })
})

describe('active threads on the approved cards', () => {
  it('draws each thread title as a heading linking to the thread', async () => {
    const out = await renderServer(<ActiveSection />)
    expect(out).toMatch(/<h2[^>]*>.*Game Thread: A @ B/)
    expect(out).toContain('data-fullname=')
    expect(out).toContain(`r/${state.posts[0]!.subreddit}`)
  })

  it('draws the compact rows when the person chose that view', async () => {
    const card = await renderServer(<ActiveSection />)
    state.settings = { blurNsfw: false, feedView: 'compact' }
    const compact = await renderServer(<ActiveSection />)
    expect(compact).toContain('Game Thread: A @ B')
    expect(compact).not.toBe(card)
  })

  it('blurs adult threads only when the setting is on', async () => {
    state.posts = [
      postView({
        id: 'n1',
        title: 'Night game',
        flags: { ...postView().flags, nsfw: true },
        media: {
          type: 'image',
          image: {
            src: 'https://i.redd.it/a.jpg',
            srcSet: '',
            cardSrcSet: '',
            fullSrcSet: '',
            width: 100,
            height: 100,
            blurred: { src: 'https://preview.redd.it/blur.jpg', srcSet: '' },
          },
        },
      }),
    ]
    const clear = await renderServer(<ActiveSection />)
    state.settings = { blurNsfw: true, feedView: 'card' }
    const blurred = await renderServer(<ActiveSection />)
    expect(blurred).not.toBe(clear)
  })

  it('is one page: no endless scroll, no Previous or Next', async () => {
    const out = await renderServer(<ActiveSection />)
    expect(out).not.toContain('rel="next"')
    expect(out).not.toContain('rel="prev"')
    expect(out).not.toContain('aria-label="Pages"')
  })

  it('reads Reddit once', async () => {
    getActiveThreads.mockClear()
    await renderServer(activePage.default())
    expect(getActiveThreads).toHaveBeenCalledTimes(1)
  })

  it('says why the list is empty with the approved empty state', async () => {
    state.posts = []
    const out = await renderServer(<ActiveSection />)
    expect(out).toContain('Nothing busy right now')
    expect(out).toContain('Game, match, and daily threads show up here while people are in them.')
    expect(out).toContain('data-feed-empty')
  })
})
