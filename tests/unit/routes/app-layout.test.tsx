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

const { default: AppLayout, metadata } = await import('@/app/(app)/layout')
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
    expect(header).toMatch(/<a [^>]*href="\/home"[^>]*>Reddit Viewer<\/a>/)
    expect(header).toMatch(/<form [^>]*action="\/search"/)
    expect(header).toMatch(/<button[^>]*aria-label="Settings"/)
    expect(header).toMatch(/<button[^>]*aria-label="Open account menu"/)
    expect(header).toContain('Sign out')
    expect(header).toContain('Blur NSFW media')
    expect(header).toMatch(/<button[^>]*aria-label="Menu"[^>]*popovertarget="app-sidebar"/i)
  })

  it('keeps the old navigation links: the feeds, the lists, and the links at the foot', async () => {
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
    ['/saved', null, 'Saved'],
    ['/user/fern_fan', null, 'You'],
    ['/user/Fern_Fan/m/news', null, 'You'],
    ['/settings', null, null],
    ['/about', null, null],
  ])('on %s the row is %s and the tab is %s', async (pathname, row, tab) => {
    nav.pathname = pathname
    state.multis = [multiView({ displayName: 'News', href: '/m/news' })]
    state.subscriptions = [subredditView({ name: 'pics', href: '/r/pics' })]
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
