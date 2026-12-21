import type * as Navigation from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sample } from '@/tests/helpers/fixtures'
import { renderServer } from '@/tests/helpers/render-server'

type Reply = unknown

const world = {
  about: undefined as Reply,
  feed: undefined as Reply,
  multis: [] as Reply,
  feedView: 'card' as 'card' | 'compact',
}

const redditFetch = vi.fn(async (path: string, _options?: unknown): Promise<unknown> => {
  const reply = path.endsWith('/about')
    ? world.about
    : path === '/api/multi/mine'
      ? world.multis
      : world.feed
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
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'bob' })),
  getUsername: vi.fn(async () => 'bob'),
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

const { default: SubredditPage } = await import('@/app/(app)/r/[subreddit]/page')
const { loadMoreFeed } = await import('@/app/actions/feed')
const { RedditApiError, RedditForbiddenError } = await import('@/lib/reddit/errors')

type Query = Record<string, string>

interface Fixture {
  id: string
  title: string
  author?: string
  stickied?: boolean
}

const link = ({ id, title, author = 'fernfan', stickied = false }: Fixture) => ({
  ...sample('Link', (value) => value.post_hint === 'image'),
  id,
  name: `t3_${id}`,
  title,
  author,
  author_fullname: 't2_zzzzz',
  subreddit: 'reactjs',
  subreddit_name_prefixed: 'r/reactjs',
  permalink: `/r/reactjs/comments/${id}/${title.toLowerCase().replaceAll(' ', '_')}/`,
  stickied,
  distinguished: null,
  over_18: false,
  spoiler: false,
  saved: false,
  removed_by_category: null,
})

const listing = (posts: Fixture[], after: string | null = null, before: string | null = null) => ({
  kind: 'Listing',
  data: {
    after,
    before,
    children: posts.map((post) => ({ kind: 't3', data: link(post) })),
  },
})

const about = (overrides: Record<string, unknown> = {}) => ({
  kind: 't5',
  data: {
    ...sample('Subreddit'),
    display_name: 'reactjs',
    display_name_prefixed: 'r/reactjs',
    url: '/r/reactjs/',
    title: 'Fern growers',
    subscribers: 742,
    over18: false,
    quarantine: false,
    user_is_subscriber: false,
    public_description: 'Where people grow ferns',
    public_description_html: '<div class="md"><p>Where people grow ferns</p></div>',
    ...overrides,
  },
})

const first: Fixture = { id: 'aaa', title: 'First fern' }
const second: Fixture = { id: 'bbb', title: 'Second fern', author: 'mossmaker' }

/** The page as HTML, without the comments React puts between adjacent text nodes. */
const show = async (node: React.ReactNode) =>
  (await renderServer(node, { progressiveChunkSize: Infinity })).replaceAll('<!-- -->', '')

const render = (query: Query = {}) =>
  show(
    <SubredditPage
      params={Promise.resolve({ subreddit: 'reactjs' })}
      searchParams={Promise.resolve(query)}
    />,
  )

const renderNamed = (subreddit: string) =>
  show(<SubredditPage params={Promise.resolve({ subreddit })} searchParams={Promise.resolve({})} />)

beforeEach(() => {
  redditFetch.mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  world.about = about()
  world.feed = listing([first, second])
  world.multis = []
  world.feedView = 'card'
})

/** How many controls on the page a reader knows by `name`. */
const named = (out: string, name: string) =>
  (out.match(new RegExp(`aria-label="${name}"`, 'g')) ?? []).length

const button = (out: string, name: string) =>
  out.match(new RegExp(`<button[^>]*aria-label="${name}"[^>]*>`))?.[0]

/** The links of the menu a button opens: its label and where it goes. */
function menu(out: string, name: string) {
  const trigger = button(out, name)
  const id = trigger?.match(/popovertarget="([^"]*)"/i)?.[1]
  expect(id, `a "${name}" button that opens a menu`).toBeTruthy()
  const panel = out.match(new RegExp(`id="${id}"[\\s\\S]*?</dialog>`))
  expect(panel, `the menu "${name}" opens`).toBeTruthy()
  return [...panel![0].matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((match) => ({
    href: match[1]!.replaceAll('&amp;', '&'),
    label: match[2]!.replace(/<[^>]*>/g, '').trim(),
  }))
}

const ownRoute = (href: string, route: string) => href === route || href.startsWith(`${route}?`)

/** What the page shows under its "Posts" label: the feed, without the header or the sort menu. */
function feedOf(out: string) {
  const section = out.match(/<section[^>]*aria-label="Posts"[^>]*>[\s\S]*?<\/section>/)
  expect(section, 'a section labelled Posts').toBeTruthy()
  return section![0]
}

const hrefs = (html: string) =>
  [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((match) => match[1]!.replaceAll('&amp;', '&'))

const linksToCommunity = (html: string) =>
  hrefs(html).some((href) => /^\/r\/reactjs\/?(\?.*)?$/.test(href))

describe('/r/reactjs posts', () => {
  it('draws each post as the new card, with Share and Options', async () => {
    const out = await render()

    expect(out).toContain('First fern')
    expect(out).toContain('Second fern')
    expect(named(out, 'Share')).toBe(2)
    expect(named(out, 'More')).toBe(2)
  })

  it('links each byline to its author and never to the community itself', async () => {
    const posts = feedOf(await render())

    expect(hrefs(posts)).toContain('/user/fernfan')
    expect(hrefs(posts)).toContain('/user/mossmaker')
    expect(posts).toContain('u/fernfan')
    expect(linksToCommunity(posts)).toBe(false)
  })

  it('links the compact view the same way', async () => {
    world.feedView = 'compact'
    const posts = feedOf(await render())

    expect(posts).toContain('First fern')
    expect(hrefs(posts)).toContain('/user/fernfan')
    expect(hrefs(posts)).toContain('/user/mossmaker')
    expect(linksToCommunity(posts)).toBe(false)
  })

  it('shows a deleted author as [deleted], without a link', async () => {
    world.feed = listing([{ id: 'ccc', title: 'Orphan fern', author: '[deleted]' }])
    const posts = feedOf(await render())

    expect(posts).toContain('Orphan fern')
    expect(posts).toContain('[deleted]')
    expect(hrefs(posts).filter((href) => href.startsWith('/user/'))).toEqual([])
  })

  it('says so when the community has no posts', async () => {
    world.feed = listing([])
    const out = await render()

    expect(out).toContain('Nothing here yet')
    expect(named(out, 'Share')).toBe(0)
  })
})

describe('/r/reactjs community highlights', () => {
  const pinned: Fixture = { id: 'ppp', title: 'Read the fern rules', stickied: true }
  const pinnedToo: Fixture = { id: 'qqq', title: 'Weekly fern thread', stickied: true }

  it('lists the pinned posts of the first page, each linking to its post', async () => {
    world.feed = listing([pinned, pinnedToo, first, second])
    const out = await render()

    expect(out).toMatch(/<h2[^>]*>(?:(?!<\/h2>)[\s\S])*Community highlights/)
    expect(hrefs(out)).toContain('/r/reactjs/comments/ppp/read_the_fern_rules')
    expect(hrefs(out)).toContain('/r/reactjs/comments/qqq/weekly_fern_thread')
  })

  it('does not repeat a pinned post in the feed below', async () => {
    world.feed = listing([pinned, pinnedToo, first, second])
    const out = await render()

    const links = hrefs(out)
    expect(
      links.filter((href) => href === '/r/reactjs/comments/ppp/read_the_fern_rules'),
    ).toHaveLength(1)
    expect(
      links.filter((href) => href === '/r/reactjs/comments/qqq/weekly_fern_thread'),
    ).toHaveLength(1)
    expect(named(out, 'Share')).toBe(2)
    expect(feedOf(out)).toContain('First fern')
  })

  it('has no such section when nothing is pinned', async () => {
    const out = await render()

    expect(out).not.toContain('Community highlights')
  })
})

describe('/r/reactjs Reddit requests', () => {
  it('reads the community, its first page of posts and the reader multis, once each', async () => {
    await render()

    expect(redditFetch.mock.calls.map(([path]) => path).toSorted()).toEqual([
      '/api/multi/mine',
      '/r/reactjs/about',
      '/r/reactjs/hot',
    ])
    const [, options] = redditFetch.mock.calls.find(([path]) => path === '/r/reactjs/hot')!
    expect(options).toMatchObject({
      query: { limit: 25, include_over_18: 'on', after: null, before: null },
    })
    expect((options as { query: object }).query).not.toHaveProperty('sr_detail')
  })
})

describe('/r/reactjs header', () => {
  it('names the community, its members and description, and offers Join and + Multi', async () => {
    const out = await render()

    expect(out.match(/<h1[\s>]/g)).toHaveLength(1)
    expect(out).toMatch(/<h1[^>]*>\s*r\/reactjs\s*<\/h1>/)
    expect(out).toMatch(/742 members/)
    expect(out).toContain('Where people grow ferns')
    expect(out).toMatch(/<button[^>]*>(?:<[^>]+>|\s)*Join(?:<[^>]+>|\s)*<\/button>/)
    expect(out).not.toMatch(/>\s*Joined\s*</)
    expect(out).toContain('+ Multi')
    expect(out).not.toContain('NSFW')
  })

  it('shows Joined for a member', async () => {
    world.about = about({ user_is_subscriber: true })
    const out = await render()

    expect(out).toMatch(/<button[^>]*>(?:<[^>]+>|\s)*Joined(?:<[^>]+>|\s)*<\/button>/)
  })

  it('says so when the community is NSFW', async () => {
    world.about = about({ over18: true })
    const out = await render()

    expect(out).toContain('NSFW')
  })
})

describe('/r/reactjs sorting and paging', () => {
  it('offers Hot, New, Top and Rising under the community, with Hot as the default', async () => {
    const out = await render({ sort: 'new' })
    const links = menu(out, 'Sort by: New')

    expect(links.map((item) => item.label)).toEqual(['Hot', 'New', 'Top', 'Rising'])
    const byLabel = Object.fromEntries(links.map((item) => [item.label, item.href]))
    expect(byLabel.Hot).toBe('/r/reactjs')
    expect(byLabel.New).toBe('/r/reactjs?sort=new')
    expect(byLabel.Rising).toBe('/r/reactjs?sort=rising')
    expect(ownRoute(byLabel.Top!, '/r/reactjs')).toBe(true)
    expect(byLabel.Top).toContain('sort=top')
    expect(button(await render(), 'Sort by: Hot')).toBeTruthy()
  })

  it('shows the time range when sorted by Top, under the community', async () => {
    const out = await render({ sort: 'top', t: 'day' })
    const ranges = menu(out, 'Sort by: Today')

    expect(ranges.length).toBeGreaterThan(1)
    for (const item of ranges) {
      expect(ownRoute(item.href, '/r/reactjs')).toBe(true)
      expect(item.href).toContain('sort=top')
    }
  })

  it('keeps the sort on Previous and Next', async () => {
    world.feed = listing([first, second], 't3_next', 't3_abc')
    const out = await render({ sort: 'new', after: 't3_x', count: '50' })

    const previous = out.match(/<a [^>]*href="([^"]*)"[^>]*rel="prev"/)?.[1]
    const next = out.match(/<noscript>\s*<a [^>]*href="([^"]*)"[^>]*rel="next"/)?.[1]
    expect(previous).toBeTruthy()
    expect(next).toBeTruthy()
    for (const href of [previous!, next!]) {
      const target = href.replaceAll('&amp;', '&')
      expect(ownRoute(target, '/r/reactjs')).toBe(true)
      expect(target).toContain('sort=new')
    }
  })
})

describe('/r/reactjs when Reddit refuses or fails', () => {
  const refusals = [
    ['private', 'This community is private'],
    ['quarantined', 'This community is quarantined'],
    ['banned', 'This community was banned'],
    ['gold_only', 'This community is for Reddit Premium members'],
  ] as const

  it.each(refusals)('says a %s community is, and shows no posts', async (reason, message) => {
    world.about = new RedditForbiddenError(reason)
    world.feed = new RedditForbiddenError(reason)
    const out = await render()

    expect(out).toContain(message)
    expect(out).not.toContain('First fern')
    expect(named(out, 'Share')).toBe(0)
  })

  it('still shows the posts when the header fails', async () => {
    world.about = new RedditApiError('Reddit is down', 500)
    const out = await render()

    expect(out).toContain('First fern')
    expect(named(out, 'Share')).toBe(2)
  })

  it('still shows the header when the posts fail', async () => {
    world.feed = new RedditApiError('Reddit is down', 500)
    const out = await render()

    expect(out).toMatch(/<h1[^>]*>\s*r\/reactjs\s*<\/h1>/)
    expect(out).toMatch(/<button[^>]*>(?:<[^>]+>|\s)*Join(?:<[^>]+>|\s)*<\/button>/)
    expect(out).not.toContain('First fern')
  })
})

describe('loadMoreFeed for a community', () => {
  const request = {
    source: { type: 'subreddit', name: 'reactjs' },
    sort: 'hot',
    t: 'week',
    after: 't3_a',
    count: 25,
    showSubreddit: false,
  }

  async function nextPage() {
    const result = await loadMoreFeed(request)
    if (!result.ok) throw new Error('expected the next page')
    return { after: result.data.after, out: await renderServer(<>{result.data.items}</>) }
  }

  it('draws later posts as the new card, with an author byline and no link to the community', async () => {
    world.feed = listing([first, second], 't3_bbb')
    const { out } = await nextPage()

    expect(named(out, 'Share')).toBe(2)
    expect(named(out, 'More')).toBe(2)
    expect(hrefs(out)).toContain('/user/fernfan')
    expect(hrefs(out)).toContain('/user/mossmaker')
    expect(linksToCommunity(out)).toBe(false)
  })

  it('returns the cursor after the page, and none on the last page', async () => {
    world.feed = listing([first, second], 't3_bbb')
    expect((await nextPage()).after).toBe('t3_bbb')

    world.feed = listing([first, second], null)
    expect((await nextPage()).after).toBeNull()
  })
})

describe('/r/a+b', () => {
  const calls = () => redditFetch.mock.calls.map(([path]) => path)

  it('reads the combined posts once and never asks for an about', async () => {
    await renderNamed('pics+aww')

    expect(calls().filter((path) => path === '/r/pics+aww/hot')).toHaveLength(1)
    expect(calls().filter((path) => path.endsWith('/about'))).toEqual([])
  })

  it('shows the posts and a header naming both communities, each linking to its own page', async () => {
    const out = await renderNamed('pics+aww')

    expect(out).toContain('First fern')
    expect(out).toContain('Second fern')
    const header = out.match(/<h1[^>]*>[\s\S]*?<\/h1>/)?.[0] ?? ''
    expect(header).toContain('r/pics')
    expect(header).toContain('r/aww')
    expect(hrefs(header)).toEqual(expect.arrayContaining(['/r/pics', '/r/aww']))
    expect(out).not.toMatch(/<button[^>]*>(?:<[^>]+>|\s)*Join(?:ed)?(?:<[^>]+>|\s)*<\/button>/)
    expect(out).not.toMatch(/About/)
    expect(out).not.toMatch(/[Rr]ules/)
  })

  it.each(['pics+../aww', 'pics++aww', 'a+../b', 'a++b'])(
    'refuses %s without calling Reddit for it',
    async (name) => {
      await renderNamed(name).catch(() => undefined)

      expect(calls().filter((path) => path.startsWith('/r/'))).toEqual([])
    },
  )
})
