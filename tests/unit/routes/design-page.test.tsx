import type * as Navigation from 'next/navigation'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as BottomBarModule from '@/components/islands/bottom-bar'
import type { MultiView, Page, PostView, SubredditView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { multiView, postView, subredditView } from '@/tests/helpers/views'

const state = {
  page: { items: [] as PostView[], after: null as string | null, before: null as string | null },
  error: null as unknown,
  subscriptions: [] as SubredditView[],
  multis: [] as MultiView[],
  listsError: null as unknown,
}
const getFeed = vi.fn(async (..._args: unknown[]): Promise<Page<PostView>> => {
  if (state.error) throw state.error
  return state.page
})
const getSettings = vi.fn(async () => ({
  theme: 'system',
  blurNsfw: false,
  feedView: 'card' as 'card' | 'compact',
}))
const getUsername = vi.fn(async (): Promise<string | null> => 'fern_fan')
const getMe = vi.fn(async () => ({
  icon: 'https://styles.redditmedia.com/avatar.png' as string | null,
}))
const requestTime = vi.fn(async () => 1_700_000_000_000 + 3 * 3600_000)
const getMySubscriptions = vi.fn(async (): Promise<SubredditView[]> => {
  if (state.listsError) throw state.listsError
  return state.subscriptions
})
const getMyMultis = vi.fn(async (): Promise<MultiView[]> => {
  if (state.listsError) throw state.listsError
  return state.multis
})

vi.mock('@/lib/reddit/reads', () => ({ getFeed, getMe, getMyMultis, getMySubscriptions }))
vi.mock('@/lib/auth/session', () => ({ getUsername }))
vi.mock('@/app/actions/auth', () => ({ signOut: vi.fn() }))
vi.mock('@/app/actions/settings', () => ({
  setFeedView: vi.fn(),
  setTheme: vi.fn(),
  setBlurNsfw: vi.fn(),
}))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('@/lib/settings', () => ({ getSettings }))
vi.mock('@/lib/request-time', () => ({ requestTime }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ push: vi.fn() }),
}))

const bars = vi.fn()
vi.mock('@/components/islands/bottom-bar', async (importOriginal) => {
  const original = await importOriginal<typeof BottomBarModule>()
  return {
    BottomBar: (props: Parameters<typeof original.BottomBar>[0]) => {
      bars(props)
      return original.BottomBar(props)
    },
  }
})

const { default: DesignPage, viewport } = await import('@/app/(design)/design/page')
const { default: DesignLayout, metadata } = await import('@/app/(design)/design/layout')
const errors = await import('@/lib/reddit/errors')

// The page is big enough that React would stream its larger boundaries after the shell.
const page = (params: Record<string, string> = {}) =>
  renderServer(<DesignPage params={Promise.resolve({})} searchParams={Promise.resolve(params)} />, {
    progressiveChunkSize: Infinity,
  })

const sidebar = (out: string) => out.match(/<nav [^>]*id="design-sidebar"[^>]*>[\s\S]*?<\/nav>/)![0]

/** Each link's attributes and text, whatever order the attributes come in. */
const links = (nav: string) =>
  [...nav.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({
    attributes: Object.fromEntries(
      [...match[1]!.matchAll(/([\w-]+)="([^"]*)"/g)].map((attribute) => [
        attribute[1],
        attribute[2],
      ]),
    ),
    text: match[2]!.replace(/<[^>]*>/g, ''),
  }))

beforeEach(() => {
  vi.stubEnv('NODE_ENV', 'development')
  state.page = { items: [], after: null, before: null }
  state.error = null
  state.subscriptions = []
  state.multis = []
  state.listsError = null
})

afterEach(() => {
  getUsername.mockResolvedValue('fern_fan')
  getMe.mockResolvedValue({ icon: 'https://styles.redditmedia.com/avatar.png' })
  getSettings.mockResolvedValue({ theme: 'system', blurNsfw: false, feedView: 'card' })
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

describe('/design in development', () => {
  it('shows the home feed in the redesign cards, under a search form that works without script', async () => {
    state.page = {
      items: [postView({ title: 'First post' }), postView({ id: 'def', title: 'Second post' })],
      after: 't3_def',
      before: null,
    }
    const out = await page()
    expect(out.match(/<article/g)).toHaveLength(2)
    expect(out).toContain('First post')
    expect(out).toMatch(/<form [^>]*action="\/search"/)
    expect(out).toMatch(/<input [^>]*name="q"/)
    expect(getFeed).toHaveBeenCalledWith(
      { type: 'home' },
      expect.objectContaining({ sort: 'best', after: null }),
      { communityDetail: true },
    )
  })

  it('offers the View menu as plain forms, and draws the saved view', async () => {
    state.page = { items: [postView({ title: 'First post' })], after: null, before: null }
    const card = await page()
    expect(card).toMatch(/<button[^>]*aria-label="View: Card"/)
    expect(card.match(/<input [^>]*name="view"/g)).toHaveLength(2)
    expect(card).not.toContain('data-thumbnail')

    getSettings.mockResolvedValue({ theme: 'system', blurNsfw: false, feedView: 'compact' })
    const compact = await page()
    expect(compact).toMatch(/<button[^>]*aria-label="View: Compact"/)
    expect(compact.match(/<article/g)).toHaveLength(1)
    expect(compact).toContain('data-thumbnail')
    expect(compact).toContain('First post')
  })

  it('gives each card working vote and save controls, as forms that post without script', async () => {
    state.page = {
      items: [
        postView({ id: 'abc', fullname: 't3_abc', likes: 1, score: 41, saved: true }),
        postView({ id: 'def', fullname: 't3_def', flags: { ...postView().flags, archived: true } }),
      ],
      after: null,
      before: null,
    }
    const out = await page()
    expect(out.match(/<button[^>]*type="submit" value="1" name="target"/g)).toHaveLength(2)
    expect(out.match(/<button[^>]*type="submit" value="-1" name="target"/g)).toHaveLength(2)
    expect(out.match(/<input type="hidden" name="id" value="t3_(abc|def)"/g)).toHaveLength(4)
    expect(out.match(/<button[^>]*aria-pressed="true"[^>]*>/g)?.length).toBeGreaterThanOrEqual(2)
    expect(out).toContain('Saved')
    expect(out).toContain('name="saved"')
    expect(out.match(/<button[^>]*disabled=""[^>]*name="target"/g)).toHaveLength(2)
  })

  it('pages with plain links that stay inside /design', async () => {
    state.page = { items: [postView()], after: 't3_next', before: 't3_abc' }
    const out = await page({ after: 't3_x', count: '50' })
    expect(out).toMatch(/<a [^>]*href="\/design\?after=t3_next&amp;count=75"[^>]*rel="next"/)
    expect(out).toMatch(/<a [^>]*href="\/design\?before=t3_abc&amp;count=51"[^>]*rel="prev"/)
    expect(out.replace(/<nav [^>]*aria-label="Main"[\s\S]*?<\/nav>/g, '')).not.toContain(
      'href="/home',
    )
  })

  it('falls back to the default sort for an unknown ?sort=', async () => {
    await page({ sort: 'controversial' })
    expect(getFeed).toHaveBeenLastCalledWith(
      { type: 'home' },
      expect.objectContaining({ sort: 'best' }),
      { communityDetail: true },
    )
    await page({ sort: 'rising' })
    expect(getFeed).toHaveBeenLastCalledWith(
      { type: 'home' },
      expect.objectContaining({ sort: 'rising' }),
      { communityDetail: true },
    )
  })

  it('has no Previous link on the first page, and no Next link on the last', async () => {
    state.page = { items: [postView()], after: 't3_next', before: null }
    const first = await page()
    expect(first).toContain('rel="next"')
    expect(first).not.toContain('rel="prev"')

    state.page = { items: [postView()], after: null, before: 't3_abc' }
    const last = await page({ after: 't3_x', count: '25' })
    expect(last).toContain('rel="prev"')
    expect(last).not.toContain('rel="next"')
  })

  it('says it reached the end when there is nowhere to page to', async () => {
    state.page = { items: [postView()], after: null, before: null }
    expect(await page()).toContain('reached the end')
  })

  it('says so when the feed is empty', async () => {
    expect(await page()).toContain('There are no posts to show for this sort.')
  })

  it('offers Previous under the notice when a later page is empty, back to the first page in the same sort', async () => {
    const out = await page({ sort: 'new', after: 't3_x', count: '50' })
    expect(out).toContain('There are no posts to show for this sort.')
    expect(out).toMatch(/<a [^>]*href="\/design\?sort=new"[^>]*rel="prev"/)
    expect(out).not.toContain('rel="next"')
  })

  it('answers a forbidden read with its reason', async () => {
    state.error = new errors.RedditForbiddenError('private')
    expect(await page()).toContain('This community is private')
  })

  it('leaves any other failure to the section error boundary, with the search still there', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    state.error = new Error('rate limited')
    const out = await page()
    expect(out).toContain('Switched to client rendering because the server rendering errored')
    expect(out).toContain('rate limited')
    expect(out).toContain('action="/search"')
    expect(out).not.toContain('<article')
  })

  it('wraps its pages in the layout, closed to search engines', async () => {
    expect(metadata.robots).toEqual({ index: false, follow: false })
    const out = await renderServer(
      <DesignLayout params={Promise.resolve({})}>
        <p>inside</p>
      </DesignLayout>,
    )
    expect(out).toContain('<p>inside</p>')
  })
})

describe('/design header', () => {
  const header = (out: string) => out.match(/<header[\s\S]*?<\/header>/)![0]

  it('opens with the site header: the name, the search box, the gear and the account button', async () => {
    state.page = { items: [postView()], after: null, before: null }
    const out = await page()
    expect(out.indexOf('<header')).toBeLessThan(out.indexOf('<section'))
    expect(out.indexOf('Reddit Viewer')).toBeLessThan(out.indexOf('<article'))
    const bar = header(out)
    expect(bar).toMatch(/<a [^>]*href="\/"[^>]*>Reddit Viewer<\/a>/)
    expect(bar).toMatch(/<form [^>]*action="\/search"/)
    expect(bar).toMatch(/<button[^>]*aria-label="Settings"/)
    expect(bar).toMatch(/<button[^>]*aria-label="Open account menu"/)
    expect(bar).not.toContain('aria-label="Open sidebar"')
    expect(out.match(/action="\/search"/g)).toHaveLength(1)
  })

  it('puts the account menu and the settings panel in the header, with sign out and the two settings', async () => {
    const bar = header(await page())
    expect(bar).toContain('u/fern_fan')
    expect(bar).toContain('href="/user/fern_fan"')
    expect(bar).toContain('href="/saved"')
    expect(bar).toContain('Sign out')
    expect(bar).toContain('Dark mode')
    expect(bar).toContain('Blur NSFW media')
    expect(bar).toContain('avatar.png')
  })

  it('shows the person icon when Reddit has no picture, and leaves the account out when nobody is signed in', async () => {
    getMe.mockResolvedValueOnce({ icon: null })
    const plain = header(await page())
    expect(plain).toMatch(/aria-label="Open account menu"/)
    expect(plain).not.toContain('avatar.png')

    getUsername.mockResolvedValue(null)
    const out = await page()
    expect(header(out)).toContain('aria-label="Settings"')
    expect(header(out)).not.toContain('Open account menu')
  })

  it('puts the Menu button in the header, aimed at the sidebar', async () => {
    const out = await page()
    const menu = header(out).match(/<button[^>]*aria-label="Menu"[^>]*>/)![0]
    expect(menu).toMatch(/popovertarget="design-sidebar"/i)
    expect(out).toMatch(/<nav [^>]*id="design-sidebar"[^>]*>/)
  })
})

describe('/design sidebar', () => {
  it('shows Home, Popular and All at once, with Home the only current row', async () => {
    const nav = sidebar(await page())
    expect(links(nav).map(({ attributes, text }) => [text, attributes.href])).toEqual([
      ['Home', '/home'],
      ['Popular', '/r/popular'],
      ['All', '/r/all'],
    ])
    expect(links(nav).filter(({ attributes }) => attributes['aria-current'] === 'page')).toEqual([
      expect.objectContaining({ text: 'Home' }),
    ])
  })

  it('leaves out Explore and Recent', async () => {
    const nav = sidebar(await page())
    expect(nav).not.toContain('Explore')
    expect(nav).not.toContain('Recent')
  })

  it('lists communities in order and leaves followed people out', async () => {
    state.subscriptions = [
      subredditView({ name: 'houseplants', href: '/r/houseplants', icon: 'plants.png' }),
      subredditView({
        color: null,
        href: '/user/spez',
        icon: null,
        kind: 'user',
        name: 'spez',
      }),
      subredditView({
        color: '#ff4500',
        href: '/r/Baking',
        icon: null,
        name: 'Baking',
      }),
    ]
    const nav = sidebar(await page())
    expect(links(nav).map(({ attributes, text }) => [text, attributes.href])).toEqual([
      ['Home', '/home'],
      ['Popular', '/r/popular'],
      ['All', '/r/all'],
      ['r/houseplants', '/r/houseplants'],
      ['r/Baking', '/r/Baking'],
    ])
    expect(nav).not.toContain('/user/spez')
    expect(nav).not.toContain('r/spez')
    expect(nav).toContain('plants.png')
    expect(nav).toContain('#ff4500')
    expect(nav.match(/<hr/g)).toHaveLength(1)
  })

  it('lists multis by display name', async () => {
    state.multis = [
      multiView({
        displayName: 'Weekend projects',
        href: '/m/weekend-projects',
        icon: 'multi.png',
        name: 'weekend-projects',
      }),
    ]
    const nav = sidebar(await page())
    expect(links(nav).map(({ attributes, text }) => [text, attributes.href])).toEqual([
      ['Home', '/home'],
      ['Popular', '/r/popular'],
      ['All', '/r/all'],
      ['Weekend projects', '/m/weekend-projects'],
    ])
    expect(nav).toContain('multi.png')
    expect(nav.match(/<hr/g)).toHaveLength(1)
  })

  it('draws a line before Custom Feeds and between the two sections', async () => {
    state.multis = [
      multiView({
        displayName: 'Weekend projects',
        href: '/m/weekend-projects',
        name: 'weekend-projects',
      }),
    ]
    state.subscriptions = [subredditView({ name: 'houseplants', href: '/r/houseplants' })]
    const nav = sidebar(await page())
    expect(nav.match(/<hr/g)).toHaveLength(2)
    const lines = [...nav.matchAll(/<hr/g)].map((match) => match.index)
    expect(lines[0]).toBeLessThan(nav.indexOf('Custom Feeds'))
    expect(lines[1]).toBeGreaterThan(nav.indexOf('Weekend projects'))
    expect(lines[1]).toBeLessThan(nav.indexOf('Communities'))
  })

  it('keeps the static rows when a list fails to load', async () => {
    state.listsError = new errors.RedditForbiddenError('unknown')
    const nav = sidebar(await page())
    expect(links(nav).map(({ text }) => text)).toEqual(['Home', 'Popular', 'All'])
    expect(nav).not.toContain('Custom Feeds')
    expect(nav).not.toContain('Communities')
    expect(nav).not.toContain('<hr')
  })

  it('makes no list read when nobody is signed in, and still shows the static rows', async () => {
    getUsername.mockResolvedValue(null)
    const nav = sidebar(await page())
    expect(links(nav).map(({ text }) => text)).toEqual(['Home', 'Popular', 'All'])
    expect(nav).not.toContain('<hr')
    expect(getMySubscriptions).not.toHaveBeenCalled()
    expect(getMyMultis).not.toHaveBeenCalled()
  })
})

describe('/design bottom tabs', () => {
  const barNavs = (out: string) =>
    [...out.matchAll(/<nav [^>]*aria-label="Main"[\s\S]*?<\/nav>/g)]
      .map((match) => match[0])
      .filter((nav) => nav.includes('aria-label="Show tabs"'))
  const bar = (out: string) => barNavs(out)[0]!
  it('has the five tabs as links, with Home open, and the round button, for phones', async () => {
    const nav = bar(await page())
    expect(links(nav).map(({ attributes, text }) => [text, attributes.href])).toEqual([
      ['Home', '/home'],
      ['Communities', '/subreddits'],
      ['Search', '/search'],
      ['Saved', '/saved'],
      ['You', '/user/fern_fan'],
    ])
    expect(links(nav).filter(({ attributes }) => attributes['aria-current'] === 'page')).toEqual([
      expect.objectContaining({ text: 'Home' }),
    ])
    expect(nav).toMatch(/<button[^>]*aria-label="Show tabs"/)
    expect(nav).toContain('avatar.png')
  })

  it('renders one bar, whose You tab alone waits for the picture', async () => {
    const out = await page()
    expect(out.match(/id="design-sidebar"/g)).toHaveLength(1)
    expect(out.match(/aria-label="Show tabs"/g)).toHaveLength(1)
    expect(barNavs(out)).toHaveLength(1)
    expect(bars).toHaveBeenCalledTimes(1)
  })

  it('shows the person icon on You when Reddit has no picture', async () => {
    getMe.mockResolvedValue({ icon: null })
    const nav = bar(await page())
    expect(nav).not.toContain('avatar.png')
    expect(nav).toContain('>You<')
  })

  it('leaves the bar out when nobody is signed in', async () => {
    getUsername.mockResolvedValue(null)
    expect(await page()).not.toContain('aria-label="Show tabs"')
  })

  it('lets the page draw under the notch, and only this page', () => {
    expect(viewport).toEqual({ viewportFit: 'cover' })
  })
})

describe('/design sort and time range', () => {
  const button = (out: string, name: string) =>
    out.match(new RegExp(`<button[^>]*aria-label="${name}"`))
  const panel = (out: string, id: string) =>
    out.match(new RegExp(`<dialog[^>]*id="${id}"[\\s\\S]*?</dialog>`))![0]
  const row = (html: string, label: string) =>
    html.match(new RegExp(`<a [^>]*href="([^"]*)"[^>]*>(?:(?!</a>)[\\s\\S])*?${label}</span></a>`))
  const current = (html: string) =>
    [...html.matchAll(/<a [^>]*aria-current="true"[^>]*>([\s\S]*?)<\/a>/g)].map((m) =>
      m[1]!.replace(/<[^>]*>/g, ''),
    )

  beforeEach(() => {
    state.page = { items: [postView()], after: null, before: null }
  })

  it('shows Sort on Best and no time range by default, ahead of View', async () => {
    const out = await page()
    expect(button(out, 'Sort by: Best')).toBeTruthy()
    expect(out).not.toMatch(/aria-label="Sort by: (Now|Today|This )/)
    expect(current(panel(out, 'design-sort'))).toEqual(['Best'])
    expect(out.indexOf('Sort by: Best')).toBeLessThan(out.indexOf('View: Card'))
  })

  it('links every sort from the current range and starts at page one', async () => {
    const out = await page({ sort: 'top', t: 'day', after: 't3_x', count: '25' })
    const sorts = panel(out, 'design-sort')
    expect(button(out, 'Sort by: Top')).toBeTruthy()
    expect(current(sorts)).toEqual(['Top'])
    expect(row(sorts, 'Hot')![1]).toBe('/design?sort=hot')
    expect(row(sorts, 'Best')![1]).toBe('/design')
    expect(row(sorts, 'Top')![1]).toBe('/design?sort=top&amp;t=day')
    const ranges = panel(out, 'design-range')
    expect(button(out, 'Sort by: Today')).toBeTruthy()
    expect(current(ranges)).toEqual(['Today'])
    expect(row(ranges, 'This Week')![1]).toBe('/design?sort=top&amp;t=week')
    expect(
      [...ranges.matchAll(/<a [^>]*>(?:<[^>]*>)*([A-Za-z ]+)(?:<[^>]*>)*<\/a>/g)].map((m) => m[1]),
    ).toEqual(['Now', 'Today', 'This Week', 'This Month', 'This Year', 'All Time'])
  })

  it('marks the default range when Top has no t', async () => {
    const out = await page({ sort: 'top' })
    expect(button(out, 'Sort by: This Week')).toBeTruthy()
    expect(current(panel(out, 'design-range'))).toEqual(['This Week'])
  })

  it('still shows Sort when the feed is empty', async () => {
    state.page = { items: [], after: null, before: null }
    const out = await page({ sort: 'top', t: 'month' })
    expect(out).toContain('There are no posts to show for this sort.')
    expect(button(out, 'Sort by: Top')).toBeTruthy()
    expect(button(out, 'Sort by: This Month')).toBeTruthy()
  })

  it('keeps the sort and range on Next and Previous', async () => {
    state.page = { items: [postView()], after: 't3_next', before: 't3_abc' }
    const out = await page({ sort: 'top', t: 'day', after: 't3_x', count: '50' })
    expect(out).toMatch(
      /<a [^>]*href="\/design\?sort=top&amp;t=day&amp;after=t3_next&amp;count=75"[^>]*rel="next"/,
    )
    expect(out).toMatch(
      /<a [^>]*href="\/design\?sort=top&amp;t=day&amp;before=t3_abc&amp;count=51"[^>]*rel="prev"/,
    )
  })
})

describe('/design listings and refusals', () => {
  it('shows a post once when Reddit lists it twice, and pages from the whole listing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    state.page = {
      items: [
        postView({ id: 'aaa', fullname: 't3_aaa', title: 'Repeated post' }),
        postView({ id: 'bbb', fullname: 't3_bbb', title: 'Other post' }),
        postView({ id: 'aaa', fullname: 't3_aaa', title: 'Repeated post' }),
      ],
      after: 't3_aaa',
      before: null,
    }
    const out = await page({ sort: 'top', t: 'week' })
    expect(out.match(/<article/g)).toHaveLength(2)
    expect(out).toMatch(/href="\/design\?sort=top&amp;t=week&amp;after=t3_aaa&amp;count=25"/)
    expect(error.mock.calls.some((call) => String(call[0]).includes('same key'))).toBe(false)
  })

  it('keeps the sort menus when the feed is refused, so another sort can be chosen', async () => {
    state.error = new errors.RedditForbiddenError('private')
    const out = await page({ sort: 'top', t: 'day' })
    expect(out).toContain('This community is private')
    expect(out).toMatch(/<button[^>]*aria-label="Sort by: Top"/)
    expect(out).toMatch(/<button[^>]*aria-label="Sort by: Today"/)
    expect(out).toMatch(/<a [^>]*href="\/design\?sort=hot"/)
  })
})

describe('/design anywhere else', () => {
  it.each(['production', 'test'])('is not found in %s, before it reads anything', async (env) => {
    vi.stubEnv('NODE_ENV', env)
    await expect(page()).rejects.toMatchObject({ digest: expect.stringContaining('404') })
    await expect(
      renderServer(
        <DesignLayout params={Promise.resolve({})}>
          <p>inside</p>
        </DesignLayout>,
      ),
    ).rejects.toMatchObject({ digest: expect.stringContaining('404') })
    expect(getFeed).not.toHaveBeenCalled()
    expect(getSettings).not.toHaveBeenCalled()
    expect(requestTime).not.toHaveBeenCalled()
  })
})
