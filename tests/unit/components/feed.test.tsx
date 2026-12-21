import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Page, PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { html, postView, subredditView } from '@/tests/helpers/views'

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
vi.mock('@/components/islands/copy-markdown', () => ({
  CopyMarkdown: ({ fullname, post }: { fullname: string; post: string | null }) => (
    <i data-copy={fullname} data-post={post ?? 'none'} />
  ),
}))
vi.mock('@/components/islands/translate-button', () => ({
  TranslateButton: ({ fullname, iconOnly }: { fullname: string; iconOnly?: boolean }) => (
    <i data-icon-only={iconOnly ? '' : undefined} data-translate-for={fullname} />
  ),
}))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND')
  }),
  unstable_rethrow: vi.fn(),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { PostCard, PostCardSkeleton } = await import('@/components/feed/post-card')
const { FeedSkeleton } = await import('@/components/feed/feed-skeleton')
const { SubredditHeader, SubredditHeaderSkeleton } =
  await import('@/components/subreddit/subreddit-header')
const { ForbiddenPanel } = await import('@/components/feed/forbidden-panel')
const errors = await import('@/lib/reddit/errors')

const now = 1_700_000_000_000 + 3 * 3600_000
const card = (post: PostView, blurNsfw = true, showSubreddit = true) =>
  renderServer(<PostCard blurNsfw={blurNsfw} now={now} post={post} showSubreddit={showSubreddit} />)

beforeEach(() => {
  state.page = { items: [], after: null, before: null }
  state.feedError = null
  state.subredditError = null
  state.blurNsfw = true
})

describe('PostCard', () => {
  it('points the subreddit and author links at the hover card', async () => {
    const out = await card(postView())
    expect(out).toMatch(/<a (?=[^>]*interestfor="hover-card")(?=[^>]*href="\/r\/pics")/)
    expect(out).toMatch(/<a (?=[^>]*interestfor="hover-card")(?=[^>]*href="\/user\/spez")/)
  })

  it('shows the essentials with forward links', async () => {
    const out = await card(postView())
    expect(out).toContain('href="/r/pics"')
    expect(out).toContain('href="/user/spez"')
    expect(out).toContain('>3h</time>')
    expect(out).toContain('title="Nov 14, 2023, 10:13 PM UTC"')
    expect(out).toContain('href="/r/pics/comments/abc/a_post"')
    expect(out).toContain('12<span class="narrowHidden"> comments</span>')
    expect(out).toContain('href="https://www.reddit.com/r/pics/comments/abc/a_post"')
    expect(out).toContain('aria-label="Upvote post, score 1,234"')
    expect(out).toContain('>1.2k</span>')
  })

  it('omits the subreddit on its own page and handles deleted authors', async () => {
    const out = await card(postView({ author: null }), true, false)
    expect(out).not.toContain('href="/r/pics"')
    expect(out).toContain('[deleted]')
  })

  it('shows badges, flair colors, and status', async () => {
    const out = await card(
      postView({
        distinguished: 'admin',
        flags: { nsfw: true, spoiler: true, stickied: true, locked: true, archived: false },
        flair: {
          text: 'Meta',
          parts: [{ kind: 'text', text: 'Meta' }],
          backgroundColor: '#ff4500',
          textColor: 'light',
        },
      }),
    )
    for (const text of ['Admin', 'Pinned', 'Locked', 'NSFW', 'Spoiler', 'Comments locked'])
      expect(out).toContain(text)
    expect(out).toContain('data-text="light" style="background-color:#ff4500"')
    const plain = await card(
      postView({
        distinguished: 'moderator',
        flair: {
          text: 'Tip',
          parts: [{ kind: 'text', text: 'Tip' }],
          backgroundColor: null,
          textColor: 'dark',
        },
        flags: { nsfw: false, spoiler: false, stickied: false, locked: false, archived: true },
      }),
    )
    expect(plain).toContain('>Mod<')
    expect(plain).toContain('<span class="flair">Tip</span>')
    const emoji = await card(
      postView({
        flair: {
          text: 'Funny:lul:',
          parts: [
            { kind: 'text', text: 'Funny' },
            { kind: 'emoji', name: 'lul', src: 'https://emoji.redditmedia.com/a/lul' },
          ],
          backgroundColor: null,
          textColor: 'dark',
        },
      }),
    )
    expect(emoji).toMatch(
      /Funny<img [^>]*class="emoji"[^>]*src="https:\/\/emoji\.redditmedia\.com\/a\/lul"/,
    )
    expect(emoji).toContain('alt="lul"')
    expect(emoji).not.toContain(':lul:')
    expect(plain).toContain('Archived')
    expect(plain).toMatch(/<button[^>]*disabled/)
  })

  it('blurs NSFW media only when the setting is on, and spoilers always', async () => {
    const media = {
      type: 'image' as const,
      image: { src: 'https://i.redd.it/a.jpg', srcSet: '', width: 1, height: 1, blurred: null },
    }
    const nsfw = postView({
      media,
      flags: { nsfw: true, spoiler: false, stickied: false, locked: false, archived: false },
    })
    expect(await card(nsfw, true)).toContain('<details class="reveal">')
    expect(await card(nsfw, false)).not.toContain('<details class="reveal">')
    const spoiler = postView({
      media,
      flags: { nsfw: false, spoiler: true, stickied: false, locked: false, archived: false },
    })
    expect(await card(spoiler, false)).toContain('<details class="reveal">')
  })

  it('puts self text with inline media behind the same reveal', async () => {
    const inline = html(
      '<p><span data-inline-media><a href="https://i.redd.it/a.jpg"><img src="https://i.redd.it/a.jpg"></a></span></p>',
    )
    const flags = { nsfw: true, spoiler: false, stickied: false, locked: false, archived: false }
    const hidden = await card(postView({ media: { type: 'none' }, body: inline, flags }))
    expect(hidden).toMatch(/<details class="reveal">.*<img src="https:\/\/i\.redd\.it\/a\.jpg">/)
    expect(
      await card(postView({ media: { type: 'none' }, body: inline, flags }), false),
    ).not.toContain('<details class="reveal">')
    // Plain text isn't media: it stays readable.
    const text = await card(postView({ media: { type: 'none' }, body: html('<p>Hi</p>'), flags }))
    expect(text).not.toContain('<details class="reveal">')
  })

  it('clamps long self text behind "Read more" and shows short text whole', async () => {
    const long = await card(postView({ body: html(`<p>${'word '.repeat(300)}</p>`) }))
    expect(long).toContain('<summary>Read more</summary>')
    const short = await card(postView({ body: html('<p>Short</p>') }))
    expect(short).toContain('<p>Short</p>')
    expect(short).not.toContain('Read more')
  })

  it('credits crossposts and explains removals', async () => {
    const out = await card(
      postView({
        crosspostFrom: { subreddit: 'aww', author: 'x', permalink: '/r/aww/comments/zz/t' },
        removal: 'deleted',
      }),
    )
    expect(out).toContain('Crossposted from<!-- --> <a href="/r/aww/comments/zz/t"')
    expect(out).toContain('Deleted by its author.')
    expect(await card(postView({ removal: 'removed' }))).toContain('Removed.')
  })

  it('offers copy as Markdown unless the post is gone', async () => {
    expect(await card(postView({ fullname: 't3_xyz' }))).toContain(
      '<i data-copy="t3_xyz" data-post="none"></i>',
    )
    expect(await card(postView({ removal: 'removed' }))).not.toContain('data-copy')
    expect(await card(postView({ removal: 'deleted' }))).not.toContain('data-copy')
  })

  it('offers translation on the post page only, for the title and full body', async () => {
    const post = postView({ fullname: 't3_xyz', body: html('<p>Hola a todos</p>') })
    const detail = await renderServer(
      <PostCard blurNsfw now={now} post={post} showSubreddit={false} variant="detail" />,
    )
    expect(detail).toContain('<i data-icon-only="" data-translate-for="t3_xyz"></i>')
    expect(detail).toMatch(/<h1 [^>]*data-translate=""/)
    expect(detail).toMatch(/<div [^>]*data-translate=""><p>Hola a todos<\/p>/)

    const feed = await card(post)
    expect(feed).not.toContain('data-translate')

    const removed = await renderServer(
      <PostCard
        blurNsfw
        now={now}
        post={postView({ removal: 'removed' })}
        showSubreddit={false}
        variant="detail"
      />,
    )
    expect(removed).not.toContain('data-translate-for')
  })

  it('has a matching skeleton', async () => {
    expect(await renderServer(<PostCardSkeleton />)).toContain('aria-hidden="true"')
  })
})

describe('FeedSkeleton', () => {
  it('has a busy skeleton', async () => {
    const out = await renderServer(<FeedSkeleton />)
    expect(out).toContain('aria-busy="true"')
    expect(out).toContain('Loading posts…')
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
