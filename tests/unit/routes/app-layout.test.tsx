import type * as Navigation from 'next/navigation'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MultiView, SubredditView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { multiView, subredditView } from '@/tests/helpers/views'

const nav = { pathname: '/home', params: new URLSearchParams() }
const state = {
  subscriptions: [] as SubredditView[],
  multis: [] as MultiView[],
  listsError: null as unknown,
}
const getUsername = vi.fn(async (): Promise<string | null> => 'fern_fan')
const getMe = vi.fn(async () => ({
  icon: 'https://styles.redditmedia.com/avatar.png' as string | null,
}))
const getMySubscriptions = vi.fn(async (): Promise<SubredditView[]> => {
  if (state.listsError) throw state.listsError
  return state.subscriptions
})
const getMyMultis = vi.fn(async (): Promise<MultiView[]> => state.multis)

vi.mock('@/lib/reddit/reads', () => ({ getMe, getMyMultis, getMySubscriptions }))
vi.mock('@/lib/auth/session', () => ({ getUsername }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/app/actions/auth', () => ({ signOut: vi.fn() }))
vi.mock('@/app/actions/settings', () => ({ setTheme: vi.fn(), setBlurNsfw: vi.fn() }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => nav.pathname,
  useSearchParams: () => nav.params,
}))

const { default: AppLayout, metadata, viewport } = await import('@/app/(app)/layout')
const errors = await import('@/lib/reddit/errors')

const layout = (post: React.ReactNode = null) =>
  renderServer(
    <AppLayout params={Promise.resolve({})} post={post}>
      <p>content</p>
    </AppLayout>,
    { progressiveChunkSize: Infinity },
  )

const sidebar = (out: string) => out.match(/<nav [^>]*id="app-sidebar"[^>]*>[\s\S]*?<\/nav>/)![0]
const bar = (out: string) =>
  [...out.matchAll(/<nav [^>]*aria-label="Main"[\s\S]*?<\/nav>/g)]
    .map((match) => match[0])
    .find((nav) => nav.includes('aria-label="Show tabs"'))!

/** The text of each link marked as the page being shown. */
const current = (html: string) =>
  [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)]
    .filter((match) => match[1]!.includes('aria-current="page"'))
    .map((match) => match[2]!.replace(/<[^>]*>/g, ''))

beforeEach(() => {
  nav.pathname = '/home'
  nav.params = new URLSearchParams()
  state.subscriptions = []
  state.multis = []
  state.listsError = null
})

afterEach(() => {
  getUsername.mockResolvedValue('fern_fan')
  vi.clearAllMocks()
})

describe('the signed-in layout', () => {
  it('is closed to search engines', () => {
    expect(metadata.robots).toEqual({ index: false, follow: false })
  })

  it('lets the shell draw under the notch', () => {
    expect(viewport).toEqual({ viewportFit: 'cover' })
  })

  it('has one header, one main and the sidebar, with the page and the post in main', async () => {
    const out = await layout(<p>the post</p>)
    expect(out.match(/<header/g)).toHaveLength(1)
    expect(out.match(/<main/g)).toHaveLength(1)
    expect(out.match(/id="app-sidebar"/g)).toHaveLength(1)
    const main = out.match(/<main[^>]*>([\s\S]*?)<\/main>/)![1]!
    expect(main).toBe('<p>the post</p><p>content</p>')
    expect(out.indexOf('<header')).toBeLessThan(out.indexOf('<main'))
  })

  it('puts the name, the search form, the gear and the account button in the header', async () => {
    const header = (await layout()).match(/<header[\s\S]*?<\/header>/)![0]
    expect(header).toMatch(
      /<a [^>]*href="\/home"[^>]*><svg[\s\S]*?<\/svg><span class="visually-hidden">Reddit Viewer<\/span><\/a>/,
    )
    expect(header).toMatch(/<form [^>]*action="\/search"/)
    expect(header).toMatch(/<button[^>]*aria-label="Settings"/)
    expect(header).toMatch(/<button[^>]*aria-label="Open account menu"/)
    expect(header).toContain('Sign out')
    expect(header).toContain('Blur NSFW media')
    expect(header).toMatch(/<button[^>]*aria-label="Menu"[^>]*popovertarget="app-sidebar"/i)
  })

  it('keeps the navigation links: the feeds, the lists, and the links at the foot', async () => {
    state.multis = [multiView({ displayName: 'News', href: '/m/news' })]
    state.subscriptions = [subredditView({ name: 'pics', href: '/r/pics' })]
    const out = sidebar(await layout())
    for (const href of [
      '/home',
      '/r/popular',
      '/r/all',
      '/m/news',
      '/r/pics',
      '/active',
      '/multis',
      '/about',
      '/donate',
      'https://github.com/gregrickaby/viewer-for-reddit',
    ]) {
      expect(out).toContain(`href="${href}"`)
    }
  })

  it('has five tabs for the signed-in person, and none for nobody', async () => {
    const tabs = bar(await layout())
    for (const href of ['/home', '/subreddits', '/search', '/saved', '/user/fern_fan']) {
      expect(tabs).toContain(`href="${href}"`)
    }
    getUsername.mockResolvedValue(null)
    expect(await layout()).not.toContain('aria-label="Show tabs"')
  })

  it('reads Reddit for the picture (the header and the bar share one read), the communities and the custom feeds', async () => {
    await layout()
    // `cache()` shares the picture between the header and the bar only inside a server request.
    expect(getMe.mock.calls.length).toBeLessThanOrEqual(2)
    expect(getMySubscriptions).toHaveBeenCalledTimes(1)
    expect(getMyMultis).toHaveBeenCalledTimes(1)
  })

  it('keeps the static rows when the lists are refused', async () => {
    state.listsError = new errors.RedditForbiddenError('unknown')
    const out = sidebar(await layout())
    expect(out).toContain('href="/home"')
    expect(out).not.toContain('Communities')
  })
})

describe('the current row and tab', () => {
  it.each([
    ['/home', 'Home', 'Home'],
    ['/r/popular', 'Popular', null],
    ['/r/popular/comments/abc/title', 'Popular', null],
    ['/r/ALL', 'All', null],
    ['/r/pics', 'r/pics', null],
    ['/r/Pics/comments/abc/title', 'r/pics', null],
    ['/m/news', 'News', null],
    ['/subreddits', null, 'Communities'],
    ['/search', null, 'Search'],
    ['/saved', 'Saved', 'Saved'],
    ['/user/fern_fan', null, 'You'],
    ['/user/Fern_Fan/m/news', null, 'You'],
    ['/user/spez', 'u/spez', null],
    ['/settings', null, null],
    ['/about', null, null],
  ])('on %s the row is %s and the tab is %s', async (pathname, row, tab) => {
    nav.pathname = pathname
    state.multis = [multiView({ displayName: 'News', href: '/m/news' })]
    state.subscriptions = [
      subredditView({ name: 'pics', href: '/r/pics' }),
      subredditView({ color: null, href: '/user/spez', icon: null, kind: 'user', name: 'spez' }),
    ]
    const out = await layout()
    const rows = current(sidebar(out)).map((text) => text.replace(/^r\/(?=pics)/, 'r/'))
    const expectedRow = row === null ? [] : [row]
    // The sidebar's footer links are not rows: only the lists and the top rows count.
    expect(rows.filter((text) => !['About', 'Donate', 'Active threads'].includes(text))).toEqual(
      expectedRow,
    )
    expect(current(bar(out))).toEqual(tab === null ? [] : [tab])
  })

  it('marks one row when a joined community is also a top row', async () => {
    nav.pathname = '/r/popular'
    state.subscriptions = [subredditView({ name: 'popular', href: '/r/popular' })]
    expect(current(sidebar(await layout()))).toEqual(['Popular'])
  })

  it('marks nothing before the address is known', async () => {
    nav.pathname = ''
    const out = await layout()
    expect(current(sidebar(out))).toEqual([])
    expect(current(bar(out))).toEqual([])
  })
})

/** Each link's attributes and text, whatever order the attributes come in. */
const links = (html: string) =>
  [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({
    attributes: Object.fromEntries(
      [...match[1]!.matchAll(/([\w-]+)="([^"]*)"/g)].map((attribute) => [
        attribute[1],
        attribute[2],
      ]),
    ),
    text: match[2]!.replace(/<[^>]*>/g, ''),
  }))
const header = (out: string) => out.match(/<header[\s\S]*?<\/header>/)![0]
const rows = (nav: string) =>
  links(nav).map(({ attributes, text }) => [text, attributes.href] as const)

describe('the header', () => {
  it('opens before the page, and the search form is the only one', async () => {
    const out = await layout()
    expect(out.indexOf('<header')).toBeLessThan(out.indexOf('<main'))
    expect(out.match(/action="\/search"/g)).toHaveLength(1)
    expect(header(out)).toMatch(/<input [^>]*name="q"/)
  })

  it('puts the account menu and the settings panel in the header', async () => {
    const bar = header(await layout())
    expect(bar).toContain('u/fern_fan')
    expect(bar).toContain('href="/user/fern_fan"')
    expect(bar).toContain('href="/saved"')
    expect(bar).toContain('Sign out')
    expect(bar).toContain('Display mode')
    expect(bar.match(/<input [^>]*type="radio"[^>]*name="theme"/g)).toHaveLength(3)
    for (const choice of ['Match my device', 'Light', 'Dark']) expect(bar).toContain(choice)
    expect(bar).toContain('Blur NSFW media')
    expect(bar).toContain('avatar.png')
  })

  it('shows the person icon when Reddit has no picture, and leaves the account out when nobody is signed in', async () => {
    getMe.mockResolvedValueOnce({ icon: null })
    const plain = header(await layout())
    expect(plain).toMatch(/aria-label="Open account menu"/)
    expect(plain).not.toContain('avatar.png')

    getUsername.mockResolvedValue(null)
    const out = header(await layout())
    expect(out).toContain('aria-label="Settings"')
    expect(out).not.toContain('Open account menu')
  })
})

describe('the sidebar lists', () => {
  const top = [
    ['Home', '/home'],
    ['Popular', '/r/popular'],
    ['All', '/r/all'],
    ['Saved', '/saved'],
  ]
  const createFeed = ['Create Custom Feed', '/multis#new-feed']
  const manageFeeds = ['Manage custom feeds', '/multis']
  const manage = ['Manage communities', '/subreddits']
  const lists = (nav: string) =>
    rows(nav).filter(
      ([text, href]) =>
        !/^(\/active|\/about|\/donate|https:)/.test(href!) &&
        !(text === 'Custom feeds' && href === '/multis'),
    )

  it('shows Home, Popular, All and Saved at once, and leaves out Explore and Recent', async () => {
    const nav = sidebar(await layout())
    expect(lists(nav)).toEqual([...top, createFeed, manageFeeds, manage])
    expect(nav).not.toContain('Explore')
    expect(nav).not.toContain('Recent')
  })

  it('lists communities in order, then followed people in their own section', async () => {
    state.subscriptions = [
      subredditView({ name: 'houseplants', href: '/r/houseplants', icon: 'plants.png' }),
      subredditView({ color: null, href: '/user/spez', icon: null, kind: 'user', name: 'spez' }),
      subredditView({ color: '#ff4500', href: '/r/Baking', icon: null, name: 'Baking' }),
    ]
    const nav = sidebar(await layout())
    expect(lists(nav)).toEqual([
      ...top,
      createFeed,
      manageFeeds,
      manage,
      ['r/Baking', '/r/Baking'],
      ['r/houseplants', '/r/houseplants'],
      ['u/spez', '/user/spez'],
    ])
    expect(nav.indexOf('Communities')).toBeLessThan(nav.indexOf('People'))
    expect(nav).toContain('plants.png')
    expect(nav).toContain('#ff4500')
  })

  it('lists feeds, communities and people alphabetically, ignoring case, numbers in order', async () => {
    const names = ['zebra', 'Apple', 'feed10', 'Feed2', 'mango']
    state.multis = names.map((name) => multiView({ displayName: name, href: `/m/${name}` }))
    state.subscriptions = names.flatMap((name) => [
      subredditView({ name, href: `/r/${name}` }),
      subredditView({ name, href: `/user/${name}`, kind: 'user' }),
    ])
    const given = [...state.multis]
    const out = sidebar(await layout())
    const listed = (prefix: string) =>
      [...out.matchAll(new RegExp(`href="${prefix}([^"/]+)"`, 'g'))].map((match) => match[1]!)
    const sorted = ['Apple', 'Feed2', 'feed10', 'mango', 'zebra']
    expect(listed('/m/')).toEqual(sorted)
    expect(listed('/r/').filter((name) => names.includes(name))).toEqual(sorted)
    expect(listed('/user/')).toEqual(sorted)
    expect(out.indexOf('href="/multis#new-feed"')).toBeLessThan(out.indexOf('href="/m/Apple"'))
    expect(out.indexOf('href="/multis"')).toBeGreaterThan(out.indexOf('href="/m/zebra"'))
    expect(out.indexOf('href="/multis"')).toBeLessThan(out.indexOf('href="/subreddits"'))
    expect(out.indexOf('href="/subreddits"')).toBeLessThan(out.indexOf('href="/r/Apple"'))
    expect(state.multis).toEqual(given)
  })

  it('keeps the Manage custom feeds row when there are no custom feeds', async () => {
    expect(sidebar(await layout())).toContain('href="/multis"')
  })

  it('marks neither custom feed row as current on the custom feeds page', async () => {
    nav.pathname = '/multis'
    expect(current(sidebar(await layout()))).toEqual([])
  })

  it('has no People section when nobody is followed', async () => {
    state.subscriptions = [subredditView({ name: 'pics', href: '/r/pics' })]
    expect(sidebar(await layout())).not.toContain('People')
  })

  it('links to the pages that manage custom feeds and communities', async () => {
    const nav = sidebar(await layout())
    expect(rows(nav)).toContainEqual(['Manage custom feeds', '/multis'])
    expect(rows(nav)).toContainEqual(manage)
  })

  it('offers the community filter only when there are communities', async () => {
    expect(sidebar(await layout())).not.toContain('type="search"')
    state.subscriptions = [subredditView({ name: 'pics', href: '/r/pics' })]
    const nav = sidebar(await layout())
    expect(nav).toMatch(/<input [^>]*aria-label="Filter sidebar communities"/)
    expect(nav).toMatch(/<input [^>]*placeholder="Filter communities"/)
  })

  it('lists multis by display name, before the communities, with a line between the sections', async () => {
    state.multis = [
      multiView({
        displayName: 'Weekend projects',
        href: '/m/weekend-projects',
        icon: 'multi.png',
        name: 'weekend-projects',
      }),
    ]
    state.subscriptions = [subredditView({ name: 'houseplants', href: '/r/houseplants' })]
    const nav = sidebar(await layout())
    expect(lists(nav)).toEqual([
      ...top,
      createFeed,
      ['Weekend projects', '/m/weekend-projects'],
      manageFeeds,
      manage,
      ['r/houseplants', '/r/houseplants'],
    ])
    expect(lists(nav).slice(top.length)[2]).toEqual(manageFeeds)
    expect(nav).toContain('multi.png')
    expect(nav.indexOf('Custom Feeds')).toBeLessThan(nav.indexOf('Weekend projects'))
    expect(nav.indexOf('Weekend projects')).toBeLessThan(nav.indexOf('Communities'))
    expect(nav).toContain('<hr')
  })

  it('shows only the static rows when nobody is signed in, and reads no list', async () => {
    getUsername.mockResolvedValue(null)
    const nav = sidebar(await layout())
    expect(lists(nav)).toEqual(top)
    expect(nav).not.toContain('Custom Feeds')
    expect(nav).not.toContain('Communities')
    expect(getMySubscriptions).not.toHaveBeenCalled()
    expect(getMyMultis).not.toHaveBeenCalled()
  })

  it('keeps the static rows, with no list headings, when a list fails to load', async () => {
    state.listsError = new errors.RedditForbiddenError('unknown')
    const nav = sidebar(await layout())
    expect(lists(nav)).toEqual(top)
    expect(nav).not.toContain('Custom Feeds')
    expect(nav).not.toContain('Communities')
  })
})

describe('the bottom tabs', () => {
  it('has the five tabs as links, with Home open, and the round button', async () => {
    const nav = bar(await layout())
    expect(rows(nav)).toEqual([
      ['Home', '/home'],
      ['Communities', '/subreddits'],
      ['Search', '/search'],
      ['Saved', '/saved'],
      ['You', '/user/fern_fan'],
    ])
    expect(current(nav)).toEqual(['Home'])
    expect(nav).toMatch(/<button[^>]*aria-label="Show tabs"/)
    expect(nav).toContain('avatar.png')
  })

  it('shows the person icon on You when Reddit has no picture', async () => {
    getMe.mockResolvedValue({ icon: null })
    const nav = bar(await layout())
    expect(nav).not.toContain('avatar.png')
    expect(nav).toContain('>You<')
    getMe.mockResolvedValue({ icon: 'https://styles.redditmedia.com/avatar.png' })
  })

  it('renders one bar', async () => {
    const out = await layout()
    expect(out.match(/aria-label="Show tabs"/g)).toHaveLength(1)
  })
})
