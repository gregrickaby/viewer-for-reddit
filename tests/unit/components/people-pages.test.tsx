import type * as Navigation from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sample } from '@/tests/helpers/fixtures'
import { renderServer } from '@/tests/helpers/render-server'

type Reply = unknown
type Query = Record<string, string>

const world = {
  viewer: 'bob',
  about: undefined as Reply,
  activity: undefined as Reply,
  saved: undefined as Reply,
  info: undefined as Reply,
  communities: undefined as Reply,
  people: undefined as Reply,
  posts: undefined as Reply,
  combined: undefined as Reply,
  userSearch: undefined as Reply,
  feedView: 'card' as 'card' | 'compact',
}

const redditFetch = vi.fn(async (path: string, options?: unknown): Promise<unknown> => {
  const type = String((options as { query?: { type?: unknown } } | undefined)?.query?.type ?? '')
  let reply: Reply
  if (path === '/api/multi/mine') reply = []
  else if (path === '/api/info') reply = world.info
  else if (/^\/user\/[^/]+\/about$/.test(path)) reply = world.about
  else if (/^\/user\/[^/]+\/saved$/.test(path)) reply = world.saved
  else if (/^\/user\/[^/]+\/(overview|submitted|comments)$/.test(path)) reply = world.activity
  else if (path === '/subreddits/search') reply = world.communities
  else if (path === '/users/search') reply = world.people
  else if (path === '/search' && type === 'user') reply = world.userSearch
  else if (path === '/search' && type.includes('sr')) reply = world.combined
  else if (path === '/search') reply = world.posts
  else throw new Error(`unexpected request to ${path}`)
  if (reply instanceof Error) throw reply
  return reply
})
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({
    theme: 'system',
    blurNsfw: false,
    feedView: world.feedView,
  })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: world.viewer })),
  getUsername: vi.fn(async () => world.viewer),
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
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { default: SearchPage } = await import('@/app/(app)/search/page')
const { default: ProfilePage } = await import('@/app/(app)/user/[username]/page')
const { RedditForbiddenError } = await import('@/lib/reddit/errors')

// ── Reddit replies ──────────────────────────────────────────────────────────

interface PostFixture {
  id: string
  title: string
  text?: boolean
  score?: number
  comments?: number
}

const link = ({ id, title, text = false, score = 5, comments = 12 }: PostFixture) => ({
  ...(text
    ? sample(
        'Link',
        (value) =>
          value.is_self === true &&
          value.thumbnail === 'self' &&
          !String(value.selftext).includes('Removed'),
      )
    : sample('Link', (value) => value.post_hint === 'image')),
  id,
  name: `t3_${id}`,
  title,
  author: 'fernfan',
  subreddit: 'reactjs',
  subreddit_name_prefixed: 'r/reactjs',
  permalink: `/r/reactjs/comments/${id}/${title.toLowerCase().replaceAll(' ', '_')}/`,
  score,
  num_comments: comments,
  stickied: false,
  distinguished: null,
  over_18: false,
  spoiler: false,
  saved: false,
  removed_by_category: null,
})

const listing = (
  kind: 't1' | 't2' | 't3' | 't5',
  children: unknown[],
  after: string | null = null,
) => ({
  kind: 'Listing',
  data: { after, before: null, children: children.map((data) => ({ kind, data })) },
})

const postListing = (posts: PostFixture[], after: string | null = null) =>
  listing('t3', posts.map(link), after)

interface CommentFixture {
  id: string
  body: string
  author?: string
  parent?: string
  submitter?: boolean
  score?: number
  scoreHidden?: boolean
}

const comment = ({
  id,
  body,
  author = 'mossmaker',
  parent = 't3_post1',
  submitter = false,
  score = 3,
  scoreHidden = false,
}: CommentFixture) => ({
  ...sample('Comment'),
  id,
  name: `t1_${id}`,
  author,
  body,
  body_html: `<div class="md"><p>${body}</p></div>`,
  parent_id: parent,
  link_id: 't3_post1',
  is_submitter: submitter,
  subreddit: 'reactjs',
  subreddit_name_prefixed: 'r/reactjs',
  link_title: 'Growing ferns',
  link_permalink: '/r/reactjs/comments/post1/growing_ferns/',
  permalink: `/r/reactjs/comments/post1/growing_ferns/${id}/`,
  score,
  score_hidden: scoreHidden,
  saved: false,
  replies: '',
  depth: 0,
})

const commentListing = (comments: CommentFixture[], after: string | null = null) =>
  listing('t1', comments.map(comment), after)

const account = (name: string, karma = 731) => {
  const base = sample('Account') as { subreddit: Record<string, unknown> }
  return {
    ...base,
    name,
    id: `id${name}`,
    created_utc: 1_118_030_400,
    link_karma: karma - 231,
    comment_karma: 231,
    total_karma: karma,
    subreddit: { ...base.subreddit, public_description: 'I grow ferns', user_is_subscriber: false },
  }
}

const aboutReply = (name: string, karma?: number) => ({ kind: 't2', data: account(name, karma) })

// ── Reading the page ────────────────────────────────────────────────────────

/** The page as HTML, without the comments React puts between adjacent text nodes. */
const show = async (node: React.ReactNode) =>
  (await renderServer(node, { progressiveChunkSize: Infinity })).replaceAll('<!-- -->', '')

const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ')
    .trim()

const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]?.replaceAll('&amp;', '&')

function elements(html: string, tag: string) {
  return [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].map(
    (match) => ({
      attrs: match[1]!,
      inner: match[2]!,
      href: attr(match[1]!, 'href'),
      name: attr(match[1]!, 'aria-label') ?? text(match[2]!),
    }),
  )
}

const links = (html: string) => elements(html, 'a')
const buttons = (html: string) => elements(html, 'button')
const hrefs = (html: string) => links(html).map((item) => item.href)

const callsTo = (path: string) => redditFetch.mock.calls.filter(([called]) => called === path)
const queryOf = (call: unknown[] | undefined) =>
  ((call?.[1] as { query?: Record<string, unknown> } | undefined)?.query ?? {}) as Record<
    string,
    unknown
  >

// ── Rendering ───────────────────────────────────────────────────────────────

const renderSearch = (query: Query) =>
  show(<SearchPage params={Promise.resolve({})} searchParams={Promise.resolve(query)} />)

const renderProfile = (query: Query = {}, username = 'fernfan') =>
  show(<ProfilePage params={Promise.resolve({ username })} searchParams={Promise.resolve(query)} />)

beforeEach(() => {
  redditFetch.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  world.viewer = 'bob'
  world.about = aboutReply('fernfan')
  world.activity = commentListing([])
  world.saved = listing('t3', [])
  world.info = listing('t1', [])
  world.communities = listing('t5', [])
  world.people = listing('t2', [])
  world.posts = postListing([])
  world.combined = [listing('t5', []), postListing([])]
  world.userSearch = listing('t2', [])
  world.feedView = 'card'
})

// ── Behavior that works today ───────────────────────────────────────────────

describe('a suspended person', () => {
  it('says so, offers no Follow button', async () => {
    world.about = { kind: 't2', data: { name: 'gone', is_suspended: true } }
    world.activity = commentListing([])
    const out = await renderProfile({}, 'gone')

    expect(text(out)).toContain('This account has been suspended by Reddit.')
    expect(text(out)).toContain('gone')
    expect(buttons(out).map((item) => item.name)).not.toContain('Follow')
  })
})

describe('profile when one of its reads is refused', () => {
  it('still lists the activity when the profile is forbidden', async () => {
    world.about = new RedditForbiddenError('unknown')
    world.activity = commentListing([{ id: 'c1', body: 'Water them weekly' }])
    const out = await renderProfile({ tab: 'comments' })

    expect(text(out)).toContain('Water them weekly')
    expect(text(out)).not.toContain("Reddit won't show this profile's activity")
  })

  it('still shows the person when the activity is forbidden', async () => {
    world.about = aboutReply('fernfan', 731)
    world.activity = new RedditForbiddenError('unknown')
    const out = await renderProfile()

    expect(text(out)).toContain('fernfan')
    expect(text(out)).toContain("Reddit won't show this profile's activity")
  })

  it('says so when the activity is empty', async () => {
    world.activity = commentListing([])
    const out = await renderProfile()

    expect(text(out)).toContain('Nothing here yet')
  })
})

describe('second pages of search results', () => {
  it('sends the cursor for the next page of post results', async () => {
    world.posts = postListing([{ id: 'aaa', title: 'Fern care' }])
    const out = await renderSearch({ q: 'fern', tab: 'posts', after: 't3_prev', count: '25' })

    expect(text(out)).toContain('Fern care')
    const call = callsTo('/search').find((item) => String(queryOf(item).type) === 'link')
    expect(queryOf(call)).toMatchObject({ q: 'fern', after: 't3_prev', count: 25 })
  })

  it('sends the cursor for the next page of people results', async () => {
    world.people = listing('t2', [account('fernfan')])
    const out = await renderSearch({ q: 'fern', tab: 'people', after: 't2_prev', count: '25' })

    expect(hrefs(out)).toContain('/user/fernfan')
    expect(queryOf(callsTo('/users/search')[0])).toMatchObject({
      q: 'fern',
      after: 't2_prev',
      count: 25,
    })
  })
})

describe('searches Reddit refuses', () => {
  it.each(['posts', 'people'])('says so for the %s tab', async (tab) => {
    world.posts = new RedditForbiddenError('unknown')
    world.people = new RedditForbiddenError('unknown')
    const out = await renderSearch({ q: 'fern', tab })

    expect(text(out)).toContain("Reddit won't show this")
  })
})

describe('a comment with a hidden score', () => {
  it('shows the comment without its score', async () => {
    world.activity = commentListing([
      { id: 'c1', body: 'Water them weekly', score: 4242, scoreHidden: true },
    ])
    const out = await renderProfile({ tab: 'comments' })

    expect(text(out)).toContain('Water them weekly')
    expect(out).not.toContain('4242')
    expect(out).not.toContain('4.2k')
  })
})
