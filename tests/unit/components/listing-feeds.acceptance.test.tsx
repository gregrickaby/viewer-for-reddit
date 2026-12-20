import type * as Navigation from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Page, PostView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { postView, subredditView } from '@/tests/helpers/views'

const state = {
  page: { items: [] as PostView[], after: null as string | null, before: null as string | null },
}
const getFeed = vi.fn(async (..._args: unknown[]): Promise<Page<PostView>> => state.page)
vi.mock('@/lib/reddit/reads', () => ({
  getFeed,
  getSubreddit: vi.fn(async () => subredditView({ name: 'reactjs' })),
  getMyMultis: vi.fn(async () => []),
}))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/auth/session', () => ({
  getUsername: vi.fn(async () => 'bob'),
  SessionUnavailableError: class extends Error {},
}))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
vi.mock('@/app/actions/things', () => ({
  vote: vi.fn(),
  setSaved: vi.fn(),
  setHidden: vi.fn(),
  setFollowed: vi.fn(),
  report: vi.fn(),
  copyMarkdown: vi.fn(),
}))
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed: vi.fn() }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { default: SubredditPage } = await import('@/app/(app)/r/[subreddit]/page')
const { default: OwnMultiPage } = await import('@/app/(app)/m/[multi]/page')
const { default: UserMultiPage } = await import('@/app/(app)/user/[username]/m/[multi]/page')

type Query = Record<string, string>

interface Listing {
  name: string
  route: string
  title: string
  render: (query: Query) => Promise<string>
}

/** The page as HTML, without the comments React puts between adjacent text nodes. */
const show = async (node: React.ReactNode) =>
  (await renderServer(node, { progressiveChunkSize: Infinity })).replaceAll('<!-- -->', '')

const listings: Listing[] = [
  {
    name: '/r/popular',
    route: '/r/popular',
    title: 'r/popular',
    render: (query) =>
      show(
        <SubredditPage
          params={Promise.resolve({ subreddit: 'popular' })}
          searchParams={Promise.resolve(query)}
        />,
      ),
  },
  {
    name: '/r/all',
    route: '/r/all',
    title: 'r/all',
    render: (query) =>
      show(
        <SubredditPage
          params={Promise.resolve({ subreddit: 'all' })}
          searchParams={Promise.resolve(query)}
        />,
      ),
  },
  {
    name: '/m/one',
    route: '/m/one',
    title: 'm/one',
    render: (query) =>
      show(
        <OwnMultiPage
          params={Promise.resolve({ multi: 'one' })}
          searchParams={Promise.resolve(query)}
        />,
      ),
  },
  {
    name: '/user/alice/m/one',
    route: '/user/alice/m/one',
    title: 'm/one',
    render: (query) =>
      show(
        <UserMultiPage
          params={Promise.resolve({ username: 'alice', multi: 'one' })}
          searchParams={Promise.resolve(query)}
        />,
      ),
  },
]

const posts = [
  postView({ id: 'aaa', fullname: 't3_aaa', title: 'First fern' }),
  postView({ id: 'bbb', fullname: 't3_bbb', title: 'Second fern' }),
]

beforeEach(() => {
  getFeed.mockClear()
  state.page = { items: posts, after: null, before: null }
})

/** How many controls on the page a reader knows by `name`. */
const named = (out: string, name: string) =>
  (out.match(new RegExp(`aria-label="${name}"`, 'g')) ?? []).length

const hasOldCards = (out: string) =>
  posts.every((post) => out.includes(`aria-labelledby="post-${post.id}-title"`))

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

describe.each(listings)('$name', ({ route, title, render }) => {
  it('shows the posts as the Home cards under one heading', async () => {
    const out = await render({})

    expect(out.match(/<h1[\s>]/g)).toHaveLength(1)
    expect(out).toMatch(new RegExp(`<h1[^>]*>\\s*${title}\\s*</h1>`))
    expect(named(out, 'Share')).toBe(posts.length)
    expect(named(out, 'More')).toBe(posts.length)
    expect(hasOldCards(out)).toBe(false)
    expect(getFeed).toHaveBeenCalledWith(expect.anything(), expect.anything(), {
      communityDetail: true,
    })
  })

  it('offers Hot, New, Top and Rising, each on this page, with Hot as the default', async () => {
    const out = await render({ sort: 'new' })
    const links = menu(out, 'Sort by: New')

    expect(links.map((link) => link.label)).toEqual(['Hot', 'New', 'Top', 'Rising'])
    expect(out).not.toMatch(/Sort by: Best/)
    const hrefs = Object.fromEntries(links.map((link) => [link.label, link.href]))
    expect(hrefs.Hot).toBe(route)
    expect(hrefs.New).toBe(`${route}?sort=new`)
    expect(hrefs.Rising).toBe(`${route}?sort=rising`)
    expect(ownRoute(hrefs.Top!, route)).toBe(true)
    expect(hrefs.Top).toContain('sort=top')
  })

  it('shows the time range when sorted by Top, with links on this page', async () => {
    const out = await render({ sort: 'top', t: 'day' })
    const ranges = menu(out, 'Sort by: Today')

    expect(ranges.length).toBeGreaterThan(1)
    for (const link of ranges) {
      expect(ownRoute(link.href, route)).toBe(true)
      expect(link.href).toContain('sort=top')
    }
    expect(button(await render({}), 'Sort by: Hot')).toBeTruthy()
    expect(button(await render({}), 'Sort by: This Week')).toBeUndefined()
  })

  it('keeps Previous and Next on this page, with Next only behind noscript', async () => {
    state.page = { items: posts, after: 't3_next', before: 't3_abc' }
    const out = await render({ sort: 'new', after: 't3_x', count: '50' })

    expect(button(out, 'Sort by: New')).toBeTruthy()
    const previous = out.match(/<a [^>]*href="([^"]*)"[^>]*rel="prev"/)?.[1]
    const next = out.match(/<noscript>\s*<a [^>]*href="([^"]*)"[^>]*rel="next"/)?.[1]
    expect(previous).toBeTruthy()
    expect(next).toBeTruthy()
    for (const href of [previous!, next!]) {
      expect(ownRoute(href.replaceAll('&amp;', '&'), route)).toBe(true)
    }
  })

  it('says so when there are no posts, and keeps the sort menu', async () => {
    state.page = { items: [], after: null, before: null }
    const out = await render({})

    expect(out).toContain('Nothing here yet')
    expect(button(out, 'Sort by: Hot')).toBeTruthy()
    expect(out.match(/<h1[\s>]/g)).toHaveLength(1)
  })
})

describe('/user/alice/m/one', () => {
  it("names the multi's owner", async () => {
    const out = await listings[3]!.render({})
    expect(out).toContain('by u/alice')
  })
})

describe('/r/reactjs', () => {
  it('shows the posts as the new cards', async () => {
    const out = await show(
      <SubredditPage
        params={Promise.resolve({ subreddit: 'reactjs' })}
        searchParams={Promise.resolve({})}
      />,
    )

    for (const post of posts) expect(out).toContain(post.title)
    expect(hasOldCards(out)).toBe(false)
    expect(named(out, 'Share')).toBe(posts.length)
    expect(named(out, 'More')).toBe(posts.length)
    expect(out).toMatch(/<h1[^>]*>\s*r\/reactjs\s*<\/h1>/)
  })
})
