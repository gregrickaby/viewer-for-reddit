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
  multis: undefined as Reply,
  feedView: 'card' as 'card' | 'compact',
}

const redditFetch = vi.fn(async (path: string, options?: unknown): Promise<unknown> => {
  const type = String((options as { query?: { type?: unknown } } | undefined)?.query?.type ?? '')
  let reply: Reply
  if (path === '/api/multi/mine') reply = world.multis ?? []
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
const warn = vi.fn()
vi.mock('@/lib/logger', () => ({ logger: { warn, info: vi.fn(), error: vi.fn() } }))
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
const { RedditAuthError, RedditForbiddenError, RedditApiError, RedditRateLimitError } =
  await import('@/lib/reddit/errors')
const { loadMoreFeed } = await import('@/app/actions/feed')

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
  warn.mockClear()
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
  world.multis = undefined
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

  it('shows no activity', async () => {
    world.about = { kind: 't2', data: { name: 'gone', is_suspended: true } }
    world.activity = commentListing([{ id: 'c1', body: 'Water them weekly' }])
    const out = await renderProfile({}, 'gone')

    expect(text(out)).not.toContain('Water them weekly')
  })
})

describe('loading a profile', () => {
  it('starts the activity request before the profile read resolves', async () => {
    let finish: (reply: unknown) => void = () => {}
    world.about = new Promise((resolve) => (finish = resolve))
    const page = renderProfile()

    await vi.waitFor(() => expect(callsTo('/user/fernfan/overview')).toHaveLength(1))
    finish(aboutReply('fernfan'))
    await page
  })
})

describe('the add-to-multi menu on a profile', () => {
  it('is left out when the multis fail to load', async () => {
    world.multis = new RedditApiError('down', 500)
    const out = await renderProfile()

    expect(text(out)).toContain('fernfan')
    expect(out).not.toContain('Add to a multi')
  })

  it('does not hide an expired session', async () => {
    world.multis = new RedditAuthError()
    const out = await renderProfile()

    expect(out).toContain('server rendering errored')
    expect(out).toContain('NEXT_REDIRECT')
  })
})

describe('profile when one of its reads is refused', () => {
  it('names the person, and shows one wait panel, when both reads are rate limited', async () => {
    world.about = new RedditRateLimitError(90)
    world.activity = new RedditRateLimitError(90)
    const out = await renderProfile()

    expect(text(out).split('Reddit is asking us to slow down')).toHaveLength(2)
    expect(out).toMatch(/<h1[^>]*>[^<]*fernfan/)
  })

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

  it.each(['after', 'before'])(
    'opens an old community page link, which has a t5 %s cursor and no tab, on Communities',
    async (cursor) => {
      world.communities = listing('t5', [])
      await renderSearch({ q: 'fern', [cursor]: 't5_prev', count: '25' })

      expect(queryOf(callsTo('/subreddits/search')[0])).toMatchObject({
        q: 'fern',
        [cursor]: 't5_prev',
      })
      expect(callsTo('/search')).toHaveLength(0)
    },
  )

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

describe('search page edges', () => {
  const peopleCalls = () =>
    callsTo('/search').filter((item) => String(queryOf(item).type) === 'user')

  it('goes back to the start from an empty page with a cursor', async () => {
    const out = await renderSearch({ q: 'fern', tab: 'posts', after: 't3_prev', count: '50' })

    const previous = links(out).find((item) => item.attrs.includes('rel="prev"'))
    expect(previous?.href).toBe('/search?q=fern&tab=posts')
  })

  it('asks for the side panel people on the first page only', async () => {
    await renderSearch({ q: 'fern' })
    expect(peopleCalls()).toHaveLength(1)

    redditFetch.mockClear()
    await renderSearch({ q: 'fern', after: 't3_prev', count: '25' })
    expect(peopleCalls()).toHaveLength(0)
  })

  it('keeps the side panel on the first page of a query with a colon', async () => {
    await renderSearch({ q: 'author:spez' })
    expect(peopleCalls()).toHaveLength(1)
  })

  it('still offers the next page when every person on this one is suspended', async () => {
    world.people = listing('t2', [{ name: 'gone', is_suspended: true }], 't2_next')
    const out = await renderSearch({ q: 'fern', tab: 'people' })

    expect(hrefs(out).some((href) => href?.includes('after=t2_next'))).toBe(true)
    expect(text(out)).not.toContain('No people match')
  })
})

describe('search headings and landmarks', () => {
  it.each([
    ['posts', 'Posts'],
    ['communities', 'Communities'],
    ['people', 'Profiles'],
  ])('heads the %s tab with a hidden h2 between the h1 and the rows', async (tab, name) => {
    world.posts = postListing([{ id: 'aaa', title: 'Fern care' }])
    world.communities = listing('t5', [sample('Subreddit')])
    world.people = listing('t2', [account('fernfan')])
    const out = await renderSearch({ q: 'fern', tab })

    expect(out).toMatch(new RegExp(`<h2 class="visually-hidden">${name}</h2>`))
  })

  it('names the two Communities sections of the All tab differently', async () => {
    world.combined = [listing('t5', [sample('Subreddit')]), postListing([])]
    const out = await renderSearch({ q: 'fern' })

    expect(out.match(/aria-label="Related communities"/g)).toHaveLength(1)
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
    expect(out).not.toContain('4.2K')
  })
})

describe('reads a search can do without', () => {
  const secret = 'zzsecretquery'
  const logged = () => JSON.stringify(warn.mock.calls)

  it('logs one warning when the multis fail on the communities tab, and still lists communities', async () => {
    world.communities = listing('t5', [sample('Subreddit')])
    world.multis = new RedditApiError(`down ${secret}`, 500)
    const out = await renderSearch({ q: secret, tab: 'communities' })

    expect(out).not.toContain("Reddit won't show this")
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith('[reddit:search-multis] read failed', {
      error: 'RedditApiError',
    })
    expect(logged()).not.toContain(secret)
  })

  it('logs one warning when the people preview fails, and still shows the communities', async () => {
    world.combined = [listing('t5', [sample('Subreddit')]), postListing([])]
    world.userSearch = new RedditApiError(`down ${secret}`, 500)
    const out = await renderSearch({ q: secret })

    expect(out).not.toContain("Reddit won't show this")
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith('[reddit:search-people-preview] read failed', {
      error: 'RedditApiError',
    })
    expect(logged()).not.toContain(secret)
  })

  it('logs one warning when the multis fail on load more, and still returns the rows', async () => {
    world.communities = listing('t5', [sample('Subreddit')], 't5_next')
    world.multis = new RedditApiError(`down ${secret}`, 500)
    const result = await loadMoreFeed({
      source: { type: 'search', q: secret, tab: 'communities' },
      sort: 'new',
      t: 'all',
      after: 't5_prev',
      count: 25,
    })

    expect(result.ok).toBe(true)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith('[reddit:feed-multis] read failed', {
      error: 'RedditApiError',
    })
    expect(logged()).not.toContain(secret)
  })
})

describe('a person among community results', () => {
  const profileSubreddit = () => ({
    ...sample('Subreddit'),
    subreddit_type: 'user',
    display_name: 'u_carol',
    display_name_prefixed: 'u/carol',
    user_is_subscriber: false,
  })

  const expectPerson = (out: string) => {
    expect(hrefs(out)).toContain('/user/carol')
    // Not preceded by a letter, so that "user/carol" doesn't count.
    expect(out).not.toMatch(/(?<![a-z])r\/carol/)
    expect(out).not.toContain('to a custom feed')
  }

  const followKinds = (out: string) =>
    [...out.matchAll(/<input[^>]*name="kind"[^>]*>/g)].map((match) => attr(match[0], 'value'))

  it('is drawn as a person with Follow on the Communities tab', async () => {
    world.communities = listing('t5', [profileSubreddit()])
    const out = await renderSearch({ q: 'carol', tab: 'communities' })

    expectPerson(out)
    expect(followKinds(out)).toEqual(['user'])
    expect(buttons(out).map((button) => button.name)).toContain('Follow')
  })

  it('is drawn as a person on the All tab, with no Follow button in the side panel', async () => {
    world.combined = [listing('t5', [profileSubreddit()]), postListing([])]
    const out = await renderSearch({ q: 'carol' })

    expectPerson(out)
    // One form: the results row. The panel's row has none.
    expect(followKinds(out)).toEqual(['user'])
  })

  it('is drawn as a person on a page the infinite feed appends', async () => {
    world.communities = listing('t5', [profileSubreddit()])
    const result = await loadMoreFeed({
      source: { type: 'search', q: 'carol', tab: 'communities' },
      sort: 'new',
      t: 'all',
      after: 't5_prev',
      count: 25,
    })
    if (!result.ok) throw new Error('expected success')
    const out = await show(<>{result.data.items}</>)

    expectPerson(out)
    expect(followKinds(out)).toEqual(['user'])
  })
})

describe('a profile page that is empty but has a next one', () => {
  it('does not say there is nothing', async () => {
    world.activity = commentListing([], 't1_next')
    expect(await renderProfile()).not.toContain('Nothing here yet')
  })
})

describe('NSFW pictures on a profile, under the blur setting', () => {
  it('are blurred in the header', async () => {
    const { getSettings } = await import('@/lib/settings')
    vi.mocked(getSettings).mockResolvedValue({ blurNsfw: true, feedView: 'card', theme: 'system' })
    const about = aboutReply('fernfan')
    world.about = {
      ...about,
      data: {
        ...about.data,
        icon_img: 'https://i.redd.it/a.png',
        subreddit: { ...about.data.subreddit, over_18: true },
      },
    }
    expect(await renderProfile()).toContain('data-blurred="true"')
  })
})

describe('a saved page that is empty but has a next one', () => {
  it('does not say nothing is saved', async () => {
    const { drawSaved } = await import('@/components/feed/saved-list')
    const node = await drawSaved(
      { filter: 'all', query: { sort: 'new', t: 'week', after: null, before: null, count: 0 } },
      { items: [], after: 't3_next', before: null },
    )
    expect(await show(<>{node}</>)).not.toContain('Nothing saved yet')
  })
})

describe('NSFW pictures in search rows, under the blur setting', () => {
  it('are blurred in a community row', async () => {
    const { SearchCommunityRows } = await import('@/components/search/search-rows')
    const { subredditView } = await import('@/tests/helpers/views')
    const items = [subredditView({ nsfw: true, icon: 'https://i.redd.it/a.png' })]
    const out = await show(
      <ul>
        <SearchCommunityRows blurNsfw items={items} />
      </ul>,
    )
    expect(out).toContain('class="blurred"')
  })
})
