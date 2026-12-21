import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Page, PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { subredditView } from '@/tests/helpers/views'

const state = {
  page: { items: [] as PostView[], after: null as string | null, before: null as string | null },
  feedError: null as unknown,
  subredditError: null as unknown,
  blurNsfw: true,
}
const getFeed = vi.fn(async (): Promise<Page<PostView>> => {
  if (state.feedError) throw state.feedError
  return state.page
})
const getSubreddit = vi.fn(async (name: string) => {
  if (state.subredditError) throw state.subredditError
  return subredditView({ name })
})
const getMyMultis = vi.fn(async (): Promise<unknown[]> => [])
vi.mock('@/lib/reddit/reads', () => ({ getFeed, getSubreddit, getMyMultis }))
const warn = vi.fn()
vi.mock('@/lib/logger', () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() } }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: state.blurNsfw })),
}))
vi.mock('@/lib/request-time', () => ({
  requestTime: vi.fn(async () => 1_700_000_000_000 + 3 * 3600_000),
}))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  unstable_rethrow: vi.fn(),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { PostCardSkeleton } = await import('@/components/feed/post-card')
const { SubredditHeader, SubredditHeaderSkeleton } =
  await import('@/components/subreddit/subreddit-header')
const { ForbiddenPanel } = await import('@/components/feed/forbidden-panel')
const errors = await import('@/lib/reddit/errors')

beforeEach(() => {
  state.page = { items: [], after: null, before: null }
  state.feedError = null
  state.subredditError = null
  state.blurNsfw = true
})

describe('PostCardSkeleton', () => {
  it('is hidden from screen readers', async () => {
    expect(await renderServer(<PostCardSkeleton />)).toContain('aria-hidden="true"')
  })
})

describe('ForbiddenPanel', () => {
  it.each([
    ['private', 'This community is private', 'Only approved members can see its posts.'],
    ['quarantined', 'This community is quarantined', 'Reddit requires opting in'],
    ['banned', 'This community was banned', 'Reddit has banned it'],
    ['gold_only', 'This community is for Reddit Premium members', 'Reddit only shows it'],
    ['unknown', 'Reddit won&#x27;t show this', 'Reddit refused access to this page.'],
  ] as const)('explains %s as a message with a heading', async (reason, title, detail) => {
    const out = await renderServer(<ForbiddenPanel reason={reason} />)
    expect(out).toMatch(new RegExp(`<h2[^>]*>${title}</h2>`))
    expect(out).toContain(detail)
  })
})

describe('SubredditHeader', () => {
  const header = (name: string) =>
    renderServer(<SubredditHeader params={Promise.resolve({ subreddit: name })} />).then((out) =>
      out.replaceAll('<!-- -->', ''),
    )

  it('shows the banner, icon, name, and members', async () => {
    const out = await header('pics')
    expect(out).toContain(
      'background-image:url(&quot;https://styles.redditmedia.com/banner.png&quot;)',
    )
    expect(out).toMatch(/<h1[^>]*>r\/pics<\/h1>/)
    expect(out).toContain('33.5m')
    expect(out).toContain('<p>Pictures</p>')
    expect(out).toMatch(/<img [^>]*src="[^"]*icon/)
  })

  it('falls back when the community has no icon, banner, or stats', async () => {
    getSubreddit.mockResolvedValueOnce(
      subredditView({
        icon: null,
        banner: null,
        color: null,
        subscribers: null,
        description: null,
        title: '',
        nsfw: true,
      }),
    )
    const out = await header('bare')
    expect(out).not.toContain('background-image')
    expect(out).not.toContain('<img')
    expect(out).not.toContain('members')
    expect(out).toContain('NSFW')
  })

  it("offers + Multi when the multis load, and still works when they don't", async () => {
    expect(await header('pics')).toContain('aria-label="+ Multi: Add r/pics to a custom feed"')
    getMyMultis.mockRejectedValueOnce(new Error('rate limited'))
    const out = await header('pics')
    expect(out).toMatch(/<h1[^>]*>r\/pics<\/h1>/)
    expect(out).not.toContain('to a custom feed')
  })

  it('logs a failed custom feeds read', async () => {
    getMyMultis.mockRejectedValueOnce(new Error('rate limited'))
    await header('pics')
    expect(warn).toHaveBeenCalledWith('[reddit:subreddit-multis] read failed', { error: 'Error' })
  })

  it('offers Join in the redesign look, and Joined outlined', async () => {
    getSubreddit.mockResolvedValueOnce(subredditView({ name: 'pics', subscribed: false }))
    const join = await header('pics')
    expect(join).toMatch(/<button[^>]*aria-label="Join r\/pics"[^>]*>Join<\/button>/)
    getSubreddit.mockResolvedValueOnce(subredditView({ name: 'pics', subscribed: true }))
    const joined = await header('pics')
    expect(joined).toMatch(/<button[^>]*aria-label="Joined r\/pics"[^>]*>Joined<\/button>/)
    expect(joined).toMatch(/<button class="button outlined"/)
  })

  it('names a forbidden community and 404s a missing one', async () => {
    state.subredditError = new errors.RedditForbiddenError('private')
    expect(await header('secret')).toMatch(/<h1[^>]*>r\/secret<\/h1>/)
    state.subredditError = new errors.RedditNotFoundError()
    await expect(header('gone')).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('only names a rate-limited community, leaving the wait to the feed below', async () => {
    state.subredditError = new errors.RedditRateLimitError(90)
    const out = await header('pics')
    state.subredditError = null
    expect(out).toMatch(/<h1[^>]*>r\/pics<\/h1>/)
    expect(out).not.toContain('Reddit is asking us to slow down')
  })

  it('has a skeleton', async () => {
    expect(await renderServer(<SubredditHeaderSkeleton />)).toContain('Loading community…')
  })
})
