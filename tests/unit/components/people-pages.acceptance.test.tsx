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

const seenFeeds: { request: unknown }[] = []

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
vi.mock('@/components/islands/infinite-feed', () => ({
  InfiniteFeed: (props: { request: unknown }) => {
    seenFeeds.push(props)
    return null
  },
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
const { default: SavedPage } = await import('@/app/(app)/saved/page')
const { default: ProfilePage } = await import('@/app/(app)/user/[username]/page')
const { loadMoreFeed } = await import('@/app/actions/feed')
const { RedditApiError } = await import('@/lib/reddit/errors')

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

const community = (name: string, overrides: Record<string, unknown> = {}) => ({
  ...sample('Subreddit'),
  id: `id${name}`,
  name: `t5_id${name}`,
  display_name: name,
  display_name_prefixed: `r/${name}`,
  url: `/r/${name}/`,
  title: `${name} fans`,
  subreddit_type: 'public',
  subscribers: 742,
  over18: false,
  quarantine: false,
  user_is_subscriber: false,
  public_description: 'Where people grow ferns',
  public_description_html: '<div class="md"><p>Where people grow ferns</p></div>',
  ...overrides,
})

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
const linkNamed = (html: string, name: string) => links(html).find((item) => item.name === name)
const hrefs = (html: string) => links(html).map((item) => item.href)

/** The markup of the element that opens at `start`, through its closing tag. */
function balanced(html: string, start: number) {
  const tag = html.slice(start).match(/^<(\w+)/)![1]!
  const pattern = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g')
  pattern.lastIndex = start
  let depth = 0
  for (let match = pattern.exec(html); match; match = pattern.exec(html)) {
    depth += match[1] ? -1 : 1
    if (depth === 0) return html.slice(start, match.index + match[0].length)
  }
  return html.slice(start)
}

/** The element a reader knows by `name`: it is labelled with it, or by a heading that says it. */
function region(html: string, name: string) {
  const own = new RegExp(`<\\w+[^>]*\\saria-label="${name}"[^>]*>`).exec(html)
  if (own) return balanced(html, own.index)
  for (const heading of html.matchAll(/<(h[1-6])\b[^>]*\sid="([^"]*)"[^>]*>([\s\S]*?)<\/\1>/g)) {
    if (text(heading[3]!) !== name) continue
    const by = new RegExp(`<\\w+[^>]*\\saria-labelledby="${heading[2]}"[^>]*>`).exec(html)
    if (by) return balanced(html, by.index)
  }
  return null
}

/** The list row that holds `needle`, or the whole page when it is not in a row. */
function rowOf(html: string, needle: string) {
  const at = html.indexOf(needle)
  expect(at, `"${needle}" on the page`).toBeGreaterThanOrEqual(0)
  for (const tag of ['li', 'article']) {
    const open = html.lastIndexOf(`<${tag}`, at)
    if (open < 0) continue
    const row = balanced(html, open)
    if (open + row.length > at) return row
  }
  return html
}

/** How many controls on the page a reader knows by `name`. */
const named = (out: string, name: string) =>
  (out.match(new RegExp(`aria-label="${name}"`, 'g')) ?? []).length

const paths = () => redditFetch.mock.calls.map(([path]) => path)
const callsTo = (path: string) => redditFetch.mock.calls.filter(([called]) => called === path)
const queryOf = (call: unknown[] | undefined) =>
  ((call?.[1] as { query?: Record<string, unknown> } | undefined)?.query ?? {}) as Record<
    string,
    unknown
  >

const types = (call: unknown[]) =>
  String(queryOf(call).type ?? '')
    .split(',')
    .toSorted()

// ── Rendering ───────────────────────────────────────────────────────────────

const renderSearch = (query: Query) =>
  show(<SearchPage params={Promise.resolve({})} searchParams={Promise.resolve(query)} />)

const renderProfile = (query: Query = {}, username = 'fernfan') =>
  show(<ProfilePage params={Promise.resolve({ username })} searchParams={Promise.resolve(query)} />)

const renderSaved = (query: Query = {}) =>
  show(<SavedPage params={Promise.resolve({})} searchParams={Promise.resolve(query)} />)

beforeEach(() => {
  redditFetch.mockClear()
  seenFeeds.length = 0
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

// ── Search ──────────────────────────────────────────────────────────────────

const TAB_NAMES = ['All', 'Posts', 'Communities', 'Profiles']

/** The search tabs, in order, with the one that is current. */
function expectTabs(out: string, current: string) {
  const tabs = links(out).filter((item) => TAB_NAMES.includes(item.name))
  expect(
    tabs.map((item) => item.name),
    'the search tabs',
  ).toEqual(TAB_NAMES)
  expect(
    tabs.filter((item) => /aria-current="page"/.test(item.attrs)).map((item) => item.name),
  ).toEqual([current])
}

describe('search tabs', () => {
  it('opens on All when the address names no tab', async () => {
    expectTabs(await renderSearch({ q: 'fern' }), 'All')
  })

  it.each([
    ['communities', 'Communities'],
    ['people', 'Profiles'],
    ['posts', 'Posts'],
  ])('still opens %s from its old address, with %s current', async (tab, current) => {
    world.communities = listing('t5', [community('reactjs')])
    world.people = listing('t2', [account('fernfan')])
    world.posts = postListing([{ id: 'aaa', title: 'Fern care' }])

    expectTabs(await renderSearch({ q: 'fern', tab }), current)
  })
})

describe('search Posts tab', () => {
  const imagePost: PostFixture = { id: 'aaa', title: 'Fern care' }
  const textPost: PostFixture = { id: 'bbb', title: 'Fern words', text: true }

  it('shows each result as a row of community, title and counts, with no vote or save', async () => {
    world.posts = postListing([imagePost, textPost])
    const out = await renderSearch({ q: 'fern', tab: 'posts' })
    const row = rowOf(out, 'Fern care')

    expect(text(row)).toContain('5 votes')
    expect(text(row)).toContain('12 comments')
    expect(text(row)).toContain('r/reactjs')
    const title = links(row).find((item) => item.name === 'Fern care')
    expect(title?.href?.replace(/\/$/, '')).toBe('/r/reactjs/comments/aaa/fern_care')
    expect(buttons(row).filter((item) => /vote|save/i.test(item.name))).toEqual([])
    expect(named(row, 'Share')).toBe(0)
  })

  it('shows an image for a post with a thumbnail', async () => {
    world.posts = postListing([imagePost, textPost])
    const row = rowOf(await renderSearch({ q: 'fern', tab: 'posts' }), 'Fern care')

    expect(text(row)).toContain('5 votes')
    expect(row).toMatch(/<img\b/)
  })

  it('shows no image for a text post', async () => {
    world.posts = postListing([imagePost, textPost])
    const row = rowOf(await renderSearch({ q: 'fern', tab: 'posts' }), 'Fern words')

    expect(text(row)).toContain('5 votes')
    expect(row).not.toMatch(/<img\b/)
  })
})

describe('search Communities tab', () => {
  const described = community('reactjs')
  const bare = community('vuejs', {
    public_description: '',
    public_description_html: '',
    user_is_subscriber: true,
  })

  it('shows each community with its link, description, members and Join button', async () => {
    world.communities = listing('t5', [described, bare])
    const out = await renderSearch({ q: 'fern', tab: 'communities' })
    expectTabs(out, 'Communities')
    const row = rowOf(out, 'Where people grow ferns')

    expect(hrefs(row)).toContain('/r/reactjs')
    expect(text(row)).toContain('Where people grow ferns')
    expect(text(row)).toContain('742')
    expect(buttons(row).map((item) => item.name)).toContain('Join')
  })

  it('shows Joined for a member, and no empty line for a missing description', async () => {
    world.communities = listing('t5', [described, bare])
    const out = await renderSearch({ q: 'fern', tab: 'communities' })
    expectTabs(out, 'Communities')
    const row = rowOf(out, '/r/vuejs')

    expect(hrefs(row)).toContain('/r/vuejs')
    expect(buttons(row).map((item) => item.name)).toContain('Joined')
    expect(text(row)).not.toContain('Where people grow ferns')
    expect(row).not.toMatch(/<(p|div)\b[^>]*>\s*<\/\1>/)
  })
})

describe('search Profiles tab', () => {
  it('shows each person with a link to their profile and their karma', async () => {
    world.people = listing('t2', [account('fernfan', 731)])
    const out = await renderSearch({ q: 'fern', tab: 'people' })
    expectTabs(out, 'Profiles')
    const row = rowOf(out, '/user/fernfan')

    expect(hrefs(row)).toContain('/user/fernfan')
    expect(text(row)).toContain('731')
  })
})

describe('search All tab', () => {
  const posts: PostFixture[] = [
    { id: 'aaa', title: 'Fern care' },
    { id: 'bbb', title: 'Fern words', text: true },
  ]
  const communities = ['reactjs', 'vuejs', 'svelte'].map((name) => community(name))

  const searches = () =>
    callsTo('/search').filter((call) => !String(queryOf(call).type).includes('user'))

  it('asks once for communities and posts together, and lists each under its heading', async () => {
    world.combined = [listing('t5', communities), postListing(posts, 't3_next')]
    const out = await renderSearch({ q: 'fern' })

    expect(searches()).toHaveLength(1)
    expect(types(searches()[0]!)).toEqual(['link', 'sr'])
    const section = region(out, 'Communities')
    const postSection = region(out, 'Posts')
    expect(section, 'a Communities section').toBeTruthy()
    expect(postSection, 'a Posts section').toBeTruthy()
    expect(out.indexOf(section!)).toBeLessThan(out.indexOf(postSection!))
    for (const name of ['reactjs', 'vuejs', 'svelte'])
      expect(hrefs(section!)).toContain(`/r/${name}`)
    expect(text(postSection!)).toContain('Fern care')
    expect(text(postSection!)).toContain('Fern words')
  })

  it('links each section to its own tab, keeping the query', async () => {
    world.combined = [listing('t5', communities), postListing(posts, 't3_next')]
    const out = await renderSearch({ q: 'fern' })

    for (const [name, tab] of [
      ['Communities', 'communities'],
      ['Posts', 'posts'],
    ] as const) {
      const section = region(out, name)
      expect(section, `a ${name} section`).toBeTruthy()
      const more = linkNamed(section!, 'See more')
      expect(more, `"See more" in ${name}`).toBeTruthy()
      const target = new URL(more!.href!, 'https://example.test')
      expect(target.pathname).toBe('/search')
      expect(target.searchParams.get('q')).toBe('fern')
      expect(target.searchParams.get('tab')).toBe(tab)
    }
  })

  it('shows the posts and no Communities section when Reddit answers with one listing', async () => {
    world.combined = postListing(posts)
    const out = await renderSearch({ q: 'fern' })

    expect(text(out)).toContain('Fern care')
    expect(text(out)).toContain('Fern words')
    expect(region(out, 'Communities')).toBeNull()
  })

  it('asks once for posts only when the combined request is rejected, and shows them', async () => {
    world.combined = new RedditApiError('bad request', 400)
    world.posts = postListing(posts)
    const out = await renderSearch({ q: 'fern' })

    expect(searches()).toHaveLength(2)
    expect(types(searches()[0]!)).toEqual(['link', 'sr'])
    expect(types(searches()[1]!)).toEqual(['link'])
    expect(text(out)).toContain('Fern care')
    expect(text(out)).not.toContain('Reddit won')
  })

  it('shows people from their own request in a side panel named People', async () => {
    world.combined = [listing('t5', communities), postListing(posts)]
    world.userSearch = listing('t2', [account('fernfan', 731)])
    const out = await renderSearch({ q: 'fern' })

    expect(callsTo('/search').some((call) => types(call).join() === 'user')).toBe(true)
    const panel = region(out, 'People')
    expect(panel, 'a People panel').toBeTruthy()
    expect(hrefs(panel!)).toContain('/user/fernfan')
  })

  it('still shows the results, with no error, when the people request fails', async () => {
    world.combined = [listing('t5', communities), postListing(posts)]
    world.userSearch = new RedditApiError('Reddit is down', 500)
    const out = await renderSearch({ q: 'fern' })

    expect(text(out)).toContain('Fern care')
    expect(text(out)).not.toMatch(/Couldn't|Reddit won't|went wrong/)
  })

  it('loads later pages of the All tab as posts only, and appends post rows', async () => {
    world.combined = [listing('t5', communities), postListing(posts, 't3_next')]
    await renderSearch({ q: 'fern' })

    const island = seenFeeds.at(-1) as { request: Record<string, unknown> } | undefined
    expect(island, 'an infinite feed that asks for more posts').toBeTruthy()
    redditFetch.mockClear()
    world.posts = postListing([{ id: 'ccc', title: 'More ferns' }])
    const result = await loadMoreFeed(island!.request)
    if (!result.ok) throw new Error('expected the next page')
    const out = await show(<>{result.data.items}</>)

    expect(paths()).toEqual(['/search'])
    expect(types(redditFetch.mock.calls[0]!)).toEqual(['link'])
    expect(queryOf(redditFetch.mock.calls[0])).toMatchObject({ after: 't3_next' })
    expect(text(out)).toContain('More ferns')
  })
})

// ── Profile ─────────────────────────────────────────────────────────────────

describe('profile header', () => {
  it('names the person in the heading, shows u/name, and offers the three tabs', async () => {
    const out = await renderProfile()

    const headings = [...out.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((match) =>
      text(match[1]!),
    )
    expect(headings).toEqual(['fernfan'])
    expect(text(out)).toContain('u/fernfan')
    const tabs = links(out).filter((item) => ['Overview', 'Posts', 'Comments'].includes(item.name))
    expect(tabs.map((item) => item.name)).toEqual(['Overview', 'Posts', 'Comments'])
  })

  it('has an About region with karma, Reddit age and the bio', async () => {
    world.about = aboutReply('fernfan', 731)
    const out = await renderProfile()

    const about = region(out, 'About')
    expect(about, 'an About region').toBeTruthy()
    const words = text(about!)
    expect(words).toMatch(/Karma\s*731|731\s*Karma/)
    expect(words).toContain('Reddit Age')
    expect(words).toContain('I grow ferns')
  })
})

describe('profile comments', () => {
  const posted = comment({ id: 'c1', body: 'Water them weekly' })

  async function rowFor(fixture: CommentFixture) {
    world.activity = commentListing([fixture])
    const out = await renderProfile({ tab: 'comments' })
    return rowOf(out, fixture.body)
  }

  it('shows the community, the post it answers, who wrote it, and what they said', async () => {
    const row = await rowFor(posted)

    expect(text(row)).toContain('commented')
    expect(text(row)).toContain('r/reactjs')
    expect(text(row)).toContain('mossmaker')
    expect(text(row)).toContain('Water them weekly')
    const title = links(row).find((item) => item.name === 'Growing ferns')
    expect(title?.href?.replace(/\/$/, '')).toBe('/r/reactjs/comments/post1/growing_ferns')
  })

  it('marks the commenter who wrote the post as OP, and nobody else', async () => {
    expect(text(await rowFor({ ...posted, submitter: true }))).toMatch(/\bOP\b/)
    const other = await rowFor(posted)
    expect(text(other)).toContain('commented')
    expect(text(other)).not.toMatch(/\bOP\b/)
  })
})

describe('profile replies', () => {
  const replies: CommentFixture[] = [
    { id: 'c1', body: 'First reply', parent: 't1_p1' },
    { id: 'c2', body: 'Second reply', parent: 't1_p2' },
    { id: 'c3', body: 'Top level words', parent: 't3_post1' },
  ]

  it('names who each reply answers, from one request for every parent', async () => {
    world.activity = commentListing(replies)
    world.info = listing('t1', [
      comment({ id: 'p1', body: 'Parent one', author: 'fernfan' }),
      comment({ id: 'p2', body: 'Parent two', author: 'ivydan' }),
    ])
    const out = await renderProfile({ tab: 'comments' })

    expect(text(rowOf(out, 'First reply'))).toMatch(/replied to (u\/)?fernfan/)
    expect(text(rowOf(out, 'Second reply'))).toMatch(/replied to (u\/)?ivydan/)
    expect(text(rowOf(out, 'Top level words'))).not.toContain('replied')
    const info = callsTo('/api/info')
    expect(info).toHaveLength(1)
    expect(new Set(String(queryOf(info[0]).id).split(','))).toEqual(new Set(['t1_p1', 't1_p2']))
  })

  it('sends no such request when no comment is a reply', async () => {
    world.activity = commentListing([replies[2]!])
    const out = await renderProfile({ tab: 'comments' })

    expect(text(rowOf(out, 'Top level words'))).toContain('commented')
    expect(callsTo('/api/info')).toHaveLength(0)
  })

  it.each([
    ['the request fails', () => new RedditApiError('Reddit is down', 500)],
    ['the parent is missing', () => listing('t1', [])],
    [
      'the parent is deleted',
      () => listing('t1', [comment({ id: 'p1', body: '[deleted]', author: '[deleted]' })]),
    ],
  ])('still shows the reply, as "replied" alone, when %s', async (_name, reply) => {
    world.activity = commentListing([replies[0]!])
    world.info = reply()
    const row = text(rowOf(await renderProfile({ tab: 'comments' }), 'First reply'))

    expect(row).toMatch(/\breplied\b/)
    expect(row).not.toContain('replied to')
  })
})

describe('profile Saved tab', () => {
  const savedPost: PostFixture = { id: 'sss', title: 'Kept fern' }

  /** Where the Saved tab goes, as the page's own link says. */
  async function savedAddress(username: string) {
    const out = await renderProfile({}, username)
    const tab = linkNamed(out, 'Saved')
    return tab ? Object.fromEntries(new URL(tab.href!, 'https://example.test').searchParams) : null
  }

  it.each(['fernfan', 'FERNFAN'])("is offered on the viewer's own profile, as %s", async (name) => {
    world.viewer = 'Fernfan'
    world.about = aboutReply(name)

    expect(await savedAddress(name)).toBeTruthy()
  })

  it("opens the viewer's saved items", async () => {
    world.viewer = 'fernfan'
    world.saved = postListing([savedPost])
    const query = await savedAddress('fernfan')
    expect(query, 'a Saved tab').toBeTruthy()
    redditFetch.mockClear()
    const out = await renderProfile(query!)

    expect(paths().map((path) => path.toLowerCase())).toContain('/user/fernfan/saved')
    expect(text(out)).toContain('Kept fern')
  })

  it("is not offered on anyone else's profile, and its address sends no saved request there", async () => {
    world.viewer = 'fernfan'
    world.saved = postListing([savedPost])
    const own = await savedAddress('fernfan')
    expect(own, 'a Saved tab on the own profile').toBeTruthy()

    world.about = aboutReply('mossmaker')
    expect(await savedAddress('mossmaker')).toBeNull()
    redditFetch.mockClear()
    await renderProfile(own!, 'mossmaker')
    expect(paths().filter((path) => path.endsWith('/saved'))).toEqual([])
  })
})

// ── Saved ───────────────────────────────────────────────────────────────────

describe('saved page', () => {
  const mixed = () => {
    const first = link({ id: 'aaa', title: 'Saved fern one' })
    const second = link({ id: 'bbb', title: 'Saved fern two' })
    world.saved = {
      kind: 'Listing',
      data: {
        after: null,
        before: null,
        children: [
          { kind: 't3', data: first },
          { kind: 't1', data: comment({ id: 'c1', body: 'Saved comment words' }) },
          { kind: 't3', data: second },
        ],
      },
    }
  }

  it('draws posts as the new card and comments as the activity row, in the order returned', async () => {
    mixed()
    const out = await renderSaved()

    expect(text(rowOf(out, 'Saved comment words'))).toContain('commented')
    expect(named(out, 'Share')).toBe(2)
    expect(named(out, 'More')).toBe(3)
    const at = (needle: string) => out.indexOf(needle)
    expect(at('Saved fern one')).toBeLessThan(at('Saved comment words'))
    expect(at('Saved comment words')).toBeLessThan(at('Saved fern two'))
  })

  it('has the View menu with Card and Compact, and Card current by default', async () => {
    mixed()
    const out = await renderSaved()

    const trigger = buttons(out).find((item) => item.name === 'View: Card')
    expect(trigger, 'a "View: Card" button').toBeTruthy()
    const id = attr(trigger!.attrs, 'popoverTarget')
    const panel = out.match(new RegExp(`id="${id}"[\\s\\S]*?</dialog>`))?.[0] ?? ''
    const choices = [...buttons(panel), ...links(panel)].map((item) => item.name)
    expect(choices).toContain('Card')
    expect(choices).toContain('Compact')
    expect(out).not.toMatch(/<details\b/)
  })

  it('draws the posts compact when the view is Compact', async () => {
    mixed()
    world.feedView = 'compact'
    const out = await renderSaved()

    expect(buttons(out).map((item) => item.name)).toContain('View: Compact')
    expect(out.match(/<details\b/g)).toHaveLength(2)
    expect(text(rowOf(out, 'Saved comment words'))).toContain('commented')
  })
})

// ── Loading more ────────────────────────────────────────────────────────────

describe('loadMoreFeed comment rows', () => {
  const sources = [
    ['Saved', { type: 'saved', filter: 'all' }],
    ['a profile', { type: 'user', name: 'fernfan', tab: 'overview' }],
  ] as const

  it.each(sources)(
    'draws the same comment row for %s, naming who it replied to',
    async (_name, source) => {
      const reply = comment({ id: 'c1', body: 'Later reply', parent: 't1_p1' })
      const page = {
        kind: 'Listing',
        data: { after: null, before: null, children: [{ kind: 't1', data: reply }] },
      }
      world.saved = page
      world.activity = page
      world.info = listing('t1', [comment({ id: 'p1', body: 'Parent one', author: 'ivydan' })])

      const result = await loadMoreFeed({
        source,
        sort: 'new',
        t: 'week',
        after: 't1_a',
        count: 25,
        showSubreddit: true,
      })
      if (!result.ok) throw new Error('expected the next page')
      const row = text(await show(<>{result.data.items}</>))

      expect(row).not.toContain('commented')
      expect(row).toMatch(/replied to (u\/)?ivydan/)
      expect(row).toContain('Later reply')
      expect(callsTo('/api/info')).toHaveLength(1)
    },
  )
})
