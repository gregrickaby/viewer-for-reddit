import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { imageSet, postView } from '@/tests/helpers/views'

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

const request = {
  source: { type: 'home' },
  sort: 'best',
  t: 'week',
  after: 't3_a',
  count: 25,
  showSubreddit: false,
}

const settings = { theme: 'system', blurNsfw: false, feedView: 'card' as 'card' | 'compact' }

beforeEach(() => {
  vi.clearAllMocks()
  getFeed.mockReset()
  getSettings.mockResolvedValue(settings)
})

async function nextPage() {
  const result = await loadMoreFeed(request)
  if (!result.ok) throw new Error('expected the next page')
  return { after: result.data.after, out: await renderServer(<>{result.data.items}</>) }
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

describe('loadMoreFeed for Home', () => {
  it('draws each post as the card, with Share, the options menu and the title link to the post', async () => {
    getFeed.mockResolvedValue({ items: posts, after: 't3_bbb', before: null })
    const { out } = await nextPage()

    for (const post of posts) expect(out).toMatch(titleLink(post))
    expect(named(out, 'Share')).toBe(posts.length)
    // The card's "..." button is named More; the panel it opens is titled Options.
    expect(named(out, 'More')).toBe(posts.length)
  })

  it('draws each post as the compact card when the reader chose the compact view', async () => {
    getSettings.mockResolvedValue({ ...settings, feedView: 'compact' })
    const image = { type: 'image' as const, image: imageSet() }
    const rows = [
      postView({ id: 'aaa', fullname: 't3_aaa', title: 'First fern', media: image }),
      postView({ id: 'bbb', fullname: 't3_bbb', title: 'Second fern', media: image }),
    ]
    getFeed.mockResolvedValue({ items: rows, after: 't3_bbb', before: null })
    const { out } = await nextPage()

    for (const post of rows) expect(out).toMatch(titleLink(post))
    // A compact row opens a post's picture under its action row; the card never does.
    expect((out.match(/Expand post/g) ?? []).length).toBe(rows.length)
  })

  it('shows a post Reddit lists twice on one page once', async () => {
    const repeated = postView({ id: 'aaa', fullname: 't3_aaa', title: 'Repeated post' })
    const other = postView({ id: 'bbb', fullname: 't3_bbb', title: 'Other post' })
    getFeed.mockResolvedValue({
      items: [repeated, other, repeated],
      after: 't3_aaa',
      before: null,
    })
    const { out } = await nextPage()

    expect((out.match(/Repeated post/g) ?? []).length).toBe(1)
    expect(out).toContain('Other post')
  })

  it('returns the cursor after the page, and none on the last page', async () => {
    getFeed.mockResolvedValue({ items: posts, after: 't3_bbb', before: null })
    expect((await nextPage()).after).toBe('t3_bbb')

    getFeed.mockResolvedValue({ items: posts, after: null, before: null })
    expect((await nextPage()).after).toBeNull()
  })
})
