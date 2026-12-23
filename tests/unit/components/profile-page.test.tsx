import type * as Navigation from 'next/navigation'
import type { ReactNode } from 'react'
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
vi.mock('@/components/islands/reload-on-return', () => ({
  ReloadOnReturn: ({ children }: { children: ReactNode }) => (
    <div data-asks-again="">{children}</div>
  ),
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

const { default: ProfilePage } = await import('@/app/(app)/user/[username]/page')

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

// ── Rendering ───────────────────────────────────────────────────────────────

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

const paths = () => redditFetch.mock.calls.map(([path]) => String(path))

describe('Reddit reads per tab', () => {
  it.each([
    ['overview', undefined, '/user/fernfan/overview'],
    ['posts', 'submitted', '/user/fernfan/submitted'],
    ['comments', 'comments', '/user/fernfan/comments'],
  ])(
    "makes the profile, the activity and the viewer's multis reads on %s",
    async (_name, tab, path) => {
      world.activity = postListing([{ id: 'aaa', title: 'Fern care' }])
      await renderProfile(tab ? { tab } : {})

      expect(paths().toSorted()).toEqual(
        [path, '/user/fernfan/about', '/api/multi/mine'].toSorted(),
      )
    },
  )

  it('makes no multis read on your own profile, and reads saved items for Saved', async () => {
    world.viewer = 'Fernfan'
    world.saved = postListing([{ id: 'aaa', title: 'Kept fern' }])
    await renderProfile({ tab: 'saved' })

    expect(paths().toSorted()).toEqual(['/user/Fernfan/saved', '/user/fernfan/about'].toSorted())
  })
})

describe('a refused profile list', () => {
  it.each([
    ['submitted', 'unknown', true],
    ['saved', 'unknown', true],
    ['saved', 'quarantined', true],
    ['saved', 'private', false],
  ] as const)('on %s, asks again after a %s refusal: %s', async (tab, reason, asks) => {
    const { RedditForbiddenError } = await import('@/lib/reddit/errors')
    world.viewer = 'Fernfan'
    world[tab === 'saved' ? 'saved' : 'activity'] = new RedditForbiddenError(reason)
    const out = await renderProfile({ tab })
    expect(out.includes('data-asks-again')).toBe(asks)
  })
})

describe('profile About panel', () => {
  it('has Follow on someone else, and none on your own profile', async () => {
    expect(buttons(await renderProfile()).map((item) => item.name)).toContain('Follow u/fernfan')
    world.viewer = 'FERNFAN'
    expect(buttons(await renderProfile()).map((item) => item.name)).not.toContain(
      'Follow u/fernfan',
    )
  })

  it('shows the cake day as the date alone, with no time or zone', async () => {
    const createdUtc = Date.parse('2022-03-03T01:18:00Z') / 1000
    world.about = { kind: 't2', data: { ...account('fernfan'), created_utc: createdUtc } }
    const out = await renderProfile()

    expect(text(out)).toContain('March 3, 2022')
    expect(text(out)).not.toContain('UTC')
  })
})

describe('profile Feed options', () => {
  it('links Hot, New and Top, keeping the tab, and has the View rows', async () => {
    const out = await renderProfile({ tab: 'comments', sort: 'top', t: 'week' })

    expect(buttons(out).map((item) => item.name)).toContain('Feed options')
    expect(hrefs(out)).toEqual(
      expect.arrayContaining([
        '/user/fernfan?tab=comments&sort=hot',
        '/user/fernfan?tab=comments',
        '/user/fernfan?tab=comments&sort=top&t=week',
        '/user/fernfan?tab=comments&sort=top&t=day',
      ]),
    )
    expect(out.match(/name="view"/g)).toHaveLength(2)
  })

  it('offers no time range under Hot', async () => {
    const out = await renderProfile({ sort: 'hot' })

    expect(hrefs(out).some((href) => href?.includes('t=day'))).toBe(false)
  })

  it('offers the View menu alone on Saved, with no sort', async () => {
    world.viewer = 'fernfan'
    const out = await renderProfile({ tab: 'saved' })

    expect(buttons(out).map((item) => item.name)).toContain('View: Card')
    expect(buttons(out).map((item) => item.name)).not.toContain('Feed options')
    expect(hrefs(out).some((href) => href?.includes('sort='))).toBe(false)
  })
})

describe('profile pages of a long list', () => {
  it('keeps the tab in the Next link and the infinite feed, and links Previous on a later page', async () => {
    world.activity = commentListing([{ id: 'c1', body: 'Water them weekly' }], 't1_next')
    const out = await renderProfile({ tab: 'comments', after: 't1_prev', count: '50' })

    expect(hrefs(out)).toContain('/user/fernfan?tab=comments&before=t1_c1&count=51')
    expect(hrefs(out)).toContain('/user/fernfan?tab=comments&after=t1_next&count=75')
  })

  it('has no page links on a short last page of the first page', async () => {
    world.activity = commentListing([{ id: 'c1', body: 'Water them weekly' }])
    const out = await renderProfile({ tab: 'comments' })

    expect(out).not.toContain('aria-label="Pages"')
    expect(text(out)).toContain("You've reached the end.")
  })

  it('goes back to the first page from an empty page with a cursor', async () => {
    world.activity = commentListing([])
    const out = await renderProfile({ after: 't1_prev', count: '25' })

    expect(hrefs(out)).toContain('/user/fernfan')
    expect(text(out)).toContain('Previous')
  })
})
