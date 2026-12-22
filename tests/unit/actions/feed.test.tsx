import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { CommentView, ListItem, PostView, SubredditView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html, imageSet, multiView, postView, subredditView } from '@/tests/helpers/views'

interface Page {
  items: PostView[]
  after: string | null
  before: null
}
const getFeed = vi.fn<(source: unknown, query: unknown) => Promise<Page>>(async () => ({
  items: [postView({ id: 'b', fullname: 't3_b' })],
  after: 't3_b',
  before: null,
}))
const getMyMultis = vi.fn(async () => [multiView()])
vi.mock('@/lib/reddit/reads', () => ({ getFeed, getMyMultis }))

const mixed = {
  items: [{ kind: 'post', post: postView() }] as ListItem[],
  after: 't3_c',
  before: null,
}
const rows = { items: [subredditView()] as SubredditView[], after: null, before: null }
const getSaved = vi.fn(async () => mixed)
const getUserListing = vi.fn(async () => mixed)
const searchPosts = vi.fn(async () => mixed)
const searchCommunityPosts = vi.fn(async () => mixed)
const searchSubreddits = vi.fn(async () => rows)
const searchPeople = vi.fn(async () => rows)
vi.mock('@/lib/reddit/people', () => ({
  getSaved,
  getUserListing,
  searchPosts,
  searchCommunityPosts,
  searchSubreddits,
  searchPeople,
}))
const getReplyTargets = vi.fn(async (_parents: readonly string[]) => new Map<string, string>())
vi.mock('@/lib/reddit/reply-targets', () => ({ getReplyTargets }))
vi.mock('@/app/actions/comments', () => ({ deleteCommentForm: vi.fn() }))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))
const settings = { blurNsfw: false, feedView: 'card' }
vi.mock('@/lib/settings', () => ({ getSettings: vi.fn(async () => settings) }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
vi.mock('@/lib/auth/session', () => ({ SessionUnavailableError: class extends Error {} }))

const { loadMoreFeed } = await import('@/app/actions/feed')
const { RedditNotFoundError } = await import('@/lib/reddit/errors')

const request = {
  source: { type: 'subreddit', name: 'pics' },
  sort: 'hot',
  t: 'week',
  after: 't3_a',
  count: 25,
}

beforeEach(() => vi.clearAllMocks())

describe('loadMoreFeed', () => {
  it('renders the next page on the server and returns the next cursor', async () => {
    const result = await loadMoreFeed(request)
    expect(getFeed).toHaveBeenCalledWith(
      { type: 'subreddit', name: 'pics' },
      { sort: 'hot', t: 'week', after: 't3_a', before: null, count: 25 },
      { communityDetail: false },
    )
    if (!result.ok) throw new Error('expected success')
    expect(result.data.after).toBe('t3_b')
    expect(await renderServer(<>{result.data.items}</>)).toContain('<article')
  })

  it.each([
    { ...request, after: 'not-a-cursor' },
    { ...request, sort: 'sideways' },
    { ...request, count: -1 },
    { ...request, source: { type: 'user', name: 'spez' } },
    { ...request, source: { type: 'search', q: '  ', tab: 'posts' } },
    { ...request, source: { type: 'saved', filter: 'everything' } },
    null,
  ])('rejects %o without calling Reddit', async (input) => {
    expect((await loadMoreFeed(input)).ok).toBe(false)
    expect(getFeed).not.toHaveBeenCalled()
  })

  it('reads a page of several communities joined with a plus, once, with the posts of each', async () => {
    const result = await loadMoreFeed({
      ...request,
      source: { type: 'subreddit', name: 'pics+aww' },
    })
    expect(getFeed).toHaveBeenCalledTimes(1)
    expect(getFeed).toHaveBeenCalledWith(
      { type: 'subreddit', name: 'pics+aww' },
      { sort: 'hot', t: 'week', after: 't3_a', before: null, count: 25 },
      { communityDetail: true },
    )
    if (!result.ok) throw new Error('expected success')
    expect(await renderServer(<>{result.data.items}</>)).toContain('<article')
  })

  it('accepts 25 joined profile subreddits of the longest valid name, the longest address allowed', async () => {
    const name = Array.from(
      { length: 25 },
      (_, i) => `u_${String(i).padStart(2, '0')}${'a'.repeat(18)}`,
    ).join('+')
    expect(name.length).toBe(574)
    expect((await loadMoreFeed({ ...request, source: { type: 'subreddit', name } })).ok).toBe(true)
  })

  it.each([
    'pics+',
    '+aww',
    'pics++aww',
    'pics+../aww',
    'pics+a b',
    `${'ab+'.repeat(25)}ab`,
    'x+'.repeat(300),
  ])('refuses the joined name %j without calling Reddit', async (name) => {
    expect((await loadMoreFeed({ ...request, source: { type: 'subreddit', name } })).ok).toBe(false)
    expect(getFeed).not.toHaveBeenCalled()
  })

  it('turns a failed read into an action error', async () => {
    getFeed.mockRejectedValueOnce(new RedditNotFoundError())
    expect(await loadMoreFeed(request)).toMatchObject({ ok: false })
  })

  const cursor = { sort: 'hot', t: 'week', after: 't3_a', before: null, count: 25 }

  it.each([
    [{ type: 'saved', filter: 'links' }, getSaved, ['links', cursor]],
    [{ type: 'user', name: 'spez', tab: 'comments' }, getUserListing, ['spez', 'comments', cursor]],
  ] as const)('renders %o as a mixed list', async (source, read, args) => {
    const result = await loadMoreFeed({ ...request, source })
    expect(read).toHaveBeenCalledWith(...args)
    if (!result.ok) throw new Error('expected success')
    expect(result.data.after).toBe('t3_c')
    expect(await renderServer(<>{result.data.items}</>)).toContain('<article')
  })

  it.each([
    [{ type: 'saved', filter: 'all' }, getSaved],
    [{ type: 'user', name: 'spez', tab: 'overview' }, getUserListing],
  ] as const)(
    'draws %o with the activity row for comments, naming who a reply answers',
    async (source, read) => {
      const reply: CommentView = {
        id: 'r1',
        fullname: 't1_r1',
        postFullname: 't3_abc',
        parentFullname: 't1_p1',
        author: 'alice',
        body: html('<p>Later reply</p>'),
        createdUtc: 1_700_000_000,
        editedUtc: null,
        score: 2,
        scoreHidden: false,
        likes: 0,
        saved: false,
        flags: {
          stickied: false,
          locked: false,
          archived: false,
          isSubmitter: false,
          collapsed: false,
        },
        distinguished: null,
        removal: null,
        flair: null,
        permalink: '/r/pics/comments/abc/a_post/r1/',
        depth: 0,
        context: {
          postTitle: 'A post',
          postPermalink: '/r/pics/comments/abc/a_post/',
          subreddit: 'pics',
        },
        mine: false,
        bodyMarkdown: null,
      }
      read.mockResolvedValueOnce({
        items: [{ kind: 'comment', comment: reply }, ...mixed.items],
        after: 't3_c',
        before: null,
      })
      getReplyTargets.mockResolvedValueOnce(new Map([['t1_p1', 'ivydan']]))

      const result = await loadMoreFeed({ ...request, source })
      if (!result.ok) throw new Error('expected success')
      const out = await renderServer(<>{result.data.items}</>)

      expect(getReplyTargets).toHaveBeenCalledTimes(1)
      expect(getReplyTargets).toHaveBeenCalledWith(['t1_p1'])
      expect(out).toMatch(/replied to/)
      expect(out).toContain('ivydan')
      expect(out).toContain('Later reply')
      expect(out).toContain('post-title-abc')
    },
  )

  it('draws a saved or profile page of posts compact when the reader chose Compact', async () => {
    settings.feedView = 'compact'
    try {
      getSaved.mockResolvedValueOnce({
        items: [
          {
            kind: 'post',
            post: postView({ media: { type: 'image', image: imageSet() } }),
          },
        ],
        after: 't3_c',
        before: null,
      })
      const result = await loadMoreFeed({ ...request, source: { type: 'saved', filter: 'all' } })
      if (!result.ok) throw new Error('expected success')
      expect(await renderServer(<>{result.data.items}</>)).toContain('Expand post')
    } finally {
      settings.feedView = 'card'
    }
  })

  it.each(['all', 'posts'] as const)(
    'renders the %s search tab as post rows, with no vote or save',
    async (tab) => {
      const result = await loadMoreFeed({ ...request, source: { type: 'search', q: 'cats', tab } })
      expect(searchPosts).toHaveBeenCalledWith('cats', cursor)
      if (!result.ok) throw new Error('expected success')
      expect(result.data.after).toBe('t3_c')
      const out = await renderServer(<>{result.data.items}</>)
      expect(out).toMatch(/<li\b/)
      expect(out).not.toContain('<article')
      expect(getReplyTargets).not.toHaveBeenCalled()
      expect(out).not.toMatch(/aria-label="(Upvote|Save)/)
    },
  )

  it("loads the next page of one community's search from that community", async () => {
    const source = { type: 'search', q: 'cats', tab: 'posts', community: 'pics' }
    expect((await loadMoreFeed({ ...request, source })).ok).toBe(true)
    expect(searchCommunityPosts).toHaveBeenCalledWith('pics', 'cats', cursor)
  })

  it('renders community and people search pages as rows, with multis for communities', async () => {
    const communities = await loadMoreFeed({
      ...request,
      source: { type: 'search', q: 'cats', tab: 'communities' },
    })
    expect(searchSubreddits).toHaveBeenCalledWith('cats', cursor)
    if (!communities.ok) throw new Error('expected success')
    expect(await renderServer(<>{communities.data.items}</>)).toContain('to a custom feed')

    getMyMultis.mockRejectedValueOnce(new Error('down'))
    const fallback = await loadMoreFeed({
      ...request,
      source: { type: 'search', q: 'cats', tab: 'communities' },
    })
    expect(fallback.ok).toBe(true)

    const people = await loadMoreFeed({
      ...request,
      source: { type: 'search', q: 'cats', tab: 'people' },
    })
    expect(searchPeople).toHaveBeenCalledWith('cats', cursor)
    expect(getMyMultis).toHaveBeenCalledTimes(2)
    if (!people.ok) throw new Error('expected success')
    expect(people.data.after).toBeNull()
  })
})

describe('posts already on screen', () => {
  it('are left out of the next page, and the new ones are named', async () => {
    getFeed.mockResolvedValueOnce({
      items: [postView({ id: 'a', fullname: 't3_a' }), postView({ id: 'b', fullname: 't3_b' })],
      after: 't3_b',
      before: null,
    })
    const result = await loadMoreFeed({ ...request, shown: ['t3_a'] })
    if (!result.ok) throw new Error('expected success')
    expect(result.data.names).toEqual(['t3_b'])
    const out = await renderServer(<>{result.data.items}</>)
    expect(out).not.toContain('data-fullname="t3_a"')
  })
})

describe('NSFW pictures in appended rows', () => {
  it('are blurred and marked under the blur setting', async () => {
    settings.blurNsfw = true
    searchPeople.mockResolvedValueOnce({
      items: [subredditView({ kind: 'user', nsfw: true, icon: 'https://i.redd.it/a.png' })],
      after: null,
      before: null,
    })
    const source = { type: 'search', q: 'x', tab: 'people' }
    const result = await loadMoreFeed({ ...request, source })
    settings.blurNsfw = false
    if (!result.ok) throw new Error('expected success')
    const out = await renderServer(<ul>{result.data.items}</ul>)
    expect(out).toContain('class="blurred"')
    expect(out).toContain('NSFW')
  })
})

describe('NSFW community rows in appended search results', () => {
  it('are marked and blurred under the blur setting', async () => {
    settings.blurNsfw = true
    searchSubreddits.mockResolvedValueOnce({
      items: [subredditView({ nsfw: true, icon: 'https://i.redd.it/a.png' })],
      after: null,
      before: null,
    })
    const source = { type: 'search', q: 'x', tab: 'communities' }
    const result = await loadMoreFeed({ ...request, source })
    settings.blurNsfw = false
    if (!result.ok) throw new Error('expected success')
    const out = await renderServer(<ul>{result.data.items}</ul>)
    expect(out).toContain('class="blurred"')
    expect(out).toContain('NSFW')
  })
})
