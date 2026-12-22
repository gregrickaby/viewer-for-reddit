import type * as Navigation from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { MultiView, SubredditView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { postView, subredditView } from '@/tests/helpers/views'

const state = {
  username: 'spez' as string | null,
  me: { name: 'spez', icon: 'https://styles.redditmedia.com/avatar.png' as string | null },
  meError: false,
  subscriptions: [] as SubredditView[],
  multis: [] as MultiView[],
  listsError: null as unknown,
}

vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => state.username) }))
vi.mock('@/lib/reddit/reads', () => ({
  getMe: vi.fn(async () => {
    if (state.meError) throw new Error('rate limited')
    return state.me
  }),
  getMySubscriptions: vi.fn(async () => {
    if (state.listsError) throw state.listsError
    return state.subscriptions
  }),
  getMyMultis: vi.fn(async () => state.multis),
  getFeed: vi.fn(async () => ({ items: [postView()], after: null, before: null })),
  getSubreddit: vi.fn(async (name: string) => subredditView({ name })),
}))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'dark', blurNsfw: false })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ push: vi.fn() }),
}))
vi.mock('@/app/actions/auth', () => ({ signOut: vi.fn() }))
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved: vi.fn() }))
vi.mock('@/app/actions/settings', () => ({
  setFeedView: vi.fn(),
  setTheme: vi.fn(),
  setBlurNsfw: vi.fn(),
}))

const { default: HomePage, metadata: homeMetadata } = await import('@/app/(app)/home/page')
const subredditPage = await import('@/app/(app)/r/[subreddit]/page')
const ownMultiPage = await import('@/app/(app)/m/[multi]/page')
const userMultiPage = await import('@/app/(app)/user/[username]/m/[multi]/page')
const { default: SettingsPage, metadata: settingsMetadata } =
  await import('@/app/(app)/settings/page')
const { default: NotFound } = await import('@/app/(app)/not-found')
const rootNotFound = await import('@/app/not-found')

const searchParams = Promise.resolve({})

beforeEach(() => {
  state.username = 'spez'
  state.me = { name: 'spez', icon: 'https://styles.redditmedia.com/avatar.png' }
  state.meError = false
  state.subscriptions = []
  state.multis = []
  state.listsError = null
})

describe('feed pages', () => {
  it('renders the home feed', async () => {
    expect(homeMetadata).toEqual({ title: 'Home' })
    const out = await renderServer(
      <HomePage params={Promise.resolve({})} searchParams={searchParams} />,
    )
    expect(out).toContain('<h1 class="visually-hidden">Home</h1>')
    expect(out).toContain('<article')
  })

  it('renders a subreddit with its header and feed', async () => {
    const params = Promise.resolve({ subreddit: 'pics' })
    expect(await subredditPage.generateMetadata({ params, searchParams })).toEqual({
      title: 'r/pics',
    })
    const out = await renderServer(
      <subredditPage.default params={params} searchParams={searchParams} />,
    )
    expect(out).toContain('r/<!-- -->pics')
    expect(out).not.toContain('href="/r/pics" class="subreddit"')
    const popular = await renderServer(
      <subredditPage.default
        params={Promise.resolve({ subreddit: 'popular' })}
        searchParams={searchParams}
      />,
    )
    expect(popular).toContain('aria-label="Sort by: Hot"')
    expect(popular).not.toContain('class="subreddit"')
  })

  it('never reads the community for Popular or All, which have no about page', async () => {
    const { getSubreddit } = await import('@/lib/reddit/reads')
    vi.mocked(getSubreddit).mockClear()
    for (const subreddit of ['popular', 'ALL']) {
      await renderServer(
        <subredditPage.default
          params={Promise.resolve({ subreddit })}
          searchParams={searchParams}
        />,
      )
    }
    expect(getSubreddit).not.toHaveBeenCalled()
  })

  it('titles Popular and All in lower case, like their heading, and other names as typed', async () => {
    const title = async (subreddit: string) =>
      (
        await subredditPage.generateMetadata({
          params: Promise.resolve({ subreddit }),
          searchParams,
        })
      ).title
    expect(await title('Popular')).toBe('r/popular')
    expect(await title('ALL')).toBe('r/all')
    expect(await title('PICS')).toBe('r/PICS')
  })

  it("renders the viewer's own multi and someone else's", async () => {
    const own = Promise.resolve({ multi: 'news' })
    expect(await ownMultiPage.generateMetadata({ params: own, searchParams })).toEqual({
      title: 'm/news',
    })
    const mine = await renderServer(
      <ownMultiPage.default params={own} searchParams={searchParams} />,
    )
    expect(mine).toMatch(/<h1[^>]*>m\/news<\/h1>/)
    expect(mine).not.toContain('by u/')
    expect(mine).toContain('aria-label="Sort by: Hot"')
    expect(mine).not.toContain('aria-label="Breadcrumb"')

    const theirs = Promise.resolve({ username: 'kn0thing', multi: 'tech' })
    expect(await userMultiPage.generateMetadata({ params: theirs, searchParams })).toEqual({
      title: 'm/tech by u/kn0thing',
    })
    const other = await renderServer(
      <userMultiPage.default params={theirs} searchParams={searchParams} />,
    )
    expect(other).toContain('by u/<!-- -->kn0thing')
  })

  it('renders nothing for /m/[multi] without a session', async () => {
    state.username = null
    const out = await renderServer(
      <ownMultiPage.default
        params={Promise.resolve({ multi: 'news' })}
        searchParams={searchParams}
      />,
    )
    expect(out).not.toMatch(/<h1[^>]*>m\/news<\/h1>/)
  })
})

describe('settings and status pages', () => {
  it('shows both settings with their current values', async () => {
    expect(settingsMetadata).toEqual({ title: 'Settings' })
    const out = await renderServer(<SettingsPage />)
    expect(out).toContain('Display mode')
    expect(out).toContain('Blur NSFW media')
  })

  it('has a friendly not-found page', async () => {
    expect(await renderServer(<NotFound />)).toContain('Reddit couldn&#x27;t find that.')
  })

  it('has a root not-found page for unknown addresses', async () => {
    expect(rootNotFound.metadata).toEqual({ title: 'Not found' })
    const out = await renderServer(<rootNotFound.default />)
    expect(out).toContain('This page doesn&#x27;t exist')
    // Not `/home`: this page can't tell whether the reader is signed in.
    expect(out).toMatch(/href="\/"[^>]*>Back to Home/)
    expect(out).not.toContain('href="/home"')
    // Framed like the public pages: a brand header linking home, and the site links.
    expect(out).toContain('<header')
    expect(out).toContain('aria-label="Reddit Viewer home"')
    expect(out).toContain('<footer')
    expect(out).toContain('404')
    expect(out).toContain('About <!-- -->Reddit Viewer')
  })
})
