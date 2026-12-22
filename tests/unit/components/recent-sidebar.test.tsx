import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { blurred, imageSet, postView } from '@/tests/helpers/views'

const state = {
  ids: [] as string[],
  posts: [] as PostView[],
  error: null as unknown,
  blurNsfw: false,
}
const getRecentPosts = vi.fn(async () => {
  if (state.error) throw state.error
  return state.posts
})
vi.mock('@/lib/reddit/recent', () => ({
  getRecentIds: vi.fn(async () => state.ids),
  getRecentPosts,
}))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ blurNsfw: state.blurNsfw })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_003_600_000) }))
vi.mock('@/app/actions/recent', () => ({ clearRecentPosts: vi.fn() }))

const { HomeColumns } = await import('@/components/feed/home-columns')
const { mapRecentPost } = await import('@/components/feed/recent-sidebar')
const { RedditAuthError } = await import('@/lib/reddit/errors')

const show = () =>
  renderServer(
    <HomeColumns>
      <p>The feed</p>
    </HomeColumns>,
    { progressiveChunkSize: Infinity },
  )

const image = imageSet({ blurred })
const withPicture = (flags: Partial<PostView['flags']> = {}) =>
  postView({
    flags: { ...postView().flags, ...flags },
    media: { type: 'image', image },
  })

beforeEach(() => {
  state.ids = ['abc']
  state.posts = [postView()]
  state.error = null
  state.blurNsfw = false
  getRecentPosts.mockClear()
})

describe('the Home sidebar', () => {
  it('shows the remembered posts beside the feed', async () => {
    const out = await show()
    expect(out).toContain('The feed')
    expect(out).toContain('aria-label="Recent posts"')
    expect(out).toContain('href="/r/pics/comments/abc/a_post"')
    expect(out).toContain('1.2K upvotes · 12 comments')
    expect(getRecentPosts).toHaveBeenCalledTimes(1)
  })

  it('draws no box and reads nothing when nothing is remembered', async () => {
    state.ids = []
    const out = await show()
    expect(out).toContain('The feed')
    expect(out).not.toContain('data-recent-posts')
    expect(getRecentPosts).not.toHaveBeenCalled()
  })

  it('draws no box when none of them can be shown', async () => {
    state.posts = []
    expect(await show()).not.toContain('aria-label="Recent posts"')
  })

  it.each([
    ['the read fails', new Error('down')],
    ['the session ended', new RedditAuthError()],
  ])('keeps the feed, with no box or error, when %s', async (_name, error) => {
    state.error = error
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const out = await show()
    expect(out).toContain('The feed')
    expect(out).not.toContain('aria-label="Recent posts"')
  })
})

describe('mapRecentPost', () => {
  const options = { blurNsfw: false, now: 1_700_003_600_000 }

  it('maps a post to a row', () => {
    expect(mapRecentPost(withPicture(), options)).toMatchObject({
      id: 'abc',
      href: '/r/pics/comments/abc/a_post',
      community: 'pics',
      communityHref: '/r/pics',
      time: '1 hr. ago',
      score: 1234,
      comments: 12,
      thumb: { src: expect.any(String) },
      gate: false,
    })
  })

  it('leaves out a hidden score and a missing picture', () => {
    expect(mapRecentPost(postView({ hideScore: true }), options)).toMatchObject({
      score: null,
      thumb: null,
    })
  })

  it("uses a link's own thumbnail", () => {
    const post = postView({
      media: { type: 'link', url: 'https://example.com', domain: 'example.com', thumbnail: image },
    })
    expect(mapRecentPost(post, options).thumb?.src).toBeTruthy()
  })

  it('covers a spoiler always, and NSFW only when the reader blurs it', () => {
    expect(mapRecentPost(withPicture({ spoiler: true }), options).gate).toBe(true)
    expect(mapRecentPost(withPicture({ nsfw: true }), options).gate).toBe(false)
    expect(mapRecentPost(withPicture({ nsfw: true }), { ...options, blurNsfw: true }).gate).toBe(
      true,
    )
  })
})
