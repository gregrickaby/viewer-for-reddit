import type { ReactNode } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The browser keeps visited pages, and draws the same server render again later.

const loadPulled = vi.fn()
const loadMoreFeed = vi.fn()
const loadRecentPosts = vi.fn()
const setSaved = vi.fn()
vi.mock('next/navigation', () => ({
  usePathname: () => '/home',
  useRouter: () => ({ replace: vi.fn() }),
}))
vi.mock('@/app/actions/pull', () => ({ loadPulled }))
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed }))
vi.mock('@/app/actions/recent-box', () => ({ loadRecentPosts }))
vi.mock('@/app/actions/things', () => ({
  report: vi.fn(),
  setHidden: vi.fn(),
  setFollowed: vi.fn(),
  setSaved,
  vote: vi.fn(),
  copyMarkdown: vi.fn(),
}))

const { focusAfterRow } = await import('@/components/islands/focus-after-row')
const { InfiniteFeed } = await import('@/components/islands/infinite-feed')
const { forgetKept } = await import('@/components/islands/kept')
const { InPost, useMarkPostOpen } = await import('@/components/islands/post-open')
const { Pulled } = await import('@/components/islands/pulled')
const { RecentRefresh } = await import('@/components/islands/recent-refresh')
const { Save } = await import('@/components/islands/save')

beforeEach(() => {
  forgetKept()
  loadPulled.mockReset().mockResolvedValue({ ok: true, data: <h2>Read again</h2> })
  loadMoreFeed.mockReset()
  loadRecentPosts.mockReset()
  setSaved.mockReset()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

describe('a relative time on a page shown again', () => {
  it('counts from when its server render was first drawn', async () => {
    vi.useFakeTimers()
    // The shared timer counts from when the module loads, so it loads after the clock is faked.
    const { LiveTime, TICK_MS } = await import('@/components/islands/live-time')
    const now = Date.now()
    const element = <LiveTime now={now} utc={now / 1000 - 10} />
    const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

    const first = render(element)
    expect(first.container.textContent).toBe('just now')
    first.unmount()
    pass(20 * 60_000)

    const again = render(element)
    expect(again.container.textContent).toBe('20 min. ago')
    pass(TICK_MS)
    expect(again.container.textContent).toBe('20 min. ago')
  })
})

describe('the recent posts box on a Home shown again', () => {
  /** Lets the frames pass that the island waits for before it changes the box. */
  const frames = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)))

  it('asks for the box once, and shows it each time without asking again', async () => {
    vi.spyOn(document, 'cookie', 'get').mockReturnValue('rv_recent=tag.abc')
    loadRecentPosts.mockResolvedValue({ ok: true, data: <p>Fetched box</p> })
    const element = (
      <div data-page-columns="">
        <div>
          <article>A post</article>
        </div>
        <div>
          <RecentRefresh seen="" stamp={907}>
            <p>Old box</p>
          </RecentRefresh>
        </div>
      </div>
    )

    const first = render(element)
    await frames()
    expect(screen.getByText('Fetched box')).toBeTruthy()
    first.unmount()

    for (let mount = 2; mount <= 3; mount++) {
      const view = render(element)
      await frames()
      expect(screen.queryByText('Old box')).toBeNull()
      expect(screen.getByText('Fetched box')).toBeTruthy()
      view.unmount()
    }
    expect(loadRecentPosts).toHaveBeenCalledTimes(1)
  })
})

describe('a saved list under an open post', () => {
  const query = { sort: 'new', t: 'all', after: null, before: null, count: 0 } as const

  /** A post opened over the page, as `PostStack` marks one. */
  function Post({ children }: { children: ReactNode }) {
    useMarkPostOpen()
    return <InPost value>{children}</InPost>
  }

  it('keeps its appended page when a save lands after the page is rendered again', async () => {
    let reach!: () => void
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
          reach = () => callback([{ isIntersecting: true }])
        }
        observe() {}
        disconnect() {}
      },
    )
    loadMoreFeed.mockResolvedValue({ ok: true, data: { items: <li>Second page</li>, after: null } })
    let answer!: (value: unknown) => void
    setSaved.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))

    // `title` stands for what a new server render changes. The feed's key stays.
    const section = (title: string) => (
      <Pulled request={{ type: 'saved', filter: 'links', query }}>
        <h2>{title}</h2>
        <InfiniteFeed
          base="/saved"
          defaultSort="new"
          key="saved"
          request={{
            source: { type: 'saved', filter: 'links' },
            sort: 'new',
            t: 'all',
            after: 't3_a',
            count: 25,
          }}
        />
      </Pulled>
    )
    const before = section('Before')
    const after = section('After')
    const tree = (list: ReactNode, open: boolean) => (
      <>
        <div data-testid="list">{list}</div>
        {open ? (
          <div data-testid="post">
            <Post>
              <Save fullname="t3_a" saved={false} />
            </Post>
          </div>
        ) : null}
      </>
    )
    const list = () => within(screen.getByTestId('list'))

    const view = render(tree(before, false))
    await act(async () => reach())
    await settle()
    expect(list().getByText('Second page')).toBeTruthy()

    view.rerender(tree(before, true))
    await settle()
    await act(async () => {
      fireEvent.click(within(screen.getByTestId('post')).getByRole('button', { name: 'Save' }))
    })
    expect(setSaved).toHaveBeenCalledOnce()

    view.rerender(tree(after, true))
    await settle()
    expect(list().getByText('Second page')).toBeTruthy()

    await act(async () => answer({ ok: true, data: { saved: true } }))
    await settle()
    view.rerender(tree(after, false))
    await settle()
    expect(list().queryByText('Second page')).not.toBeNull()
  })
})

describe('focus after a row leaves, when its neighbors have no link', () => {
  it.each([
    [
      'a later row with a link',
      '<li id="row"></li><li></li><li><a href="#later">later</a></li>',
      '<a href="#later">later</a>',
    ],
    [
      'an earlier row with a link, when no later row has one',
      '<li><a href="#earlier">earlier</a></li><li></li><li id="row"></li><li></li>',
      '<a href="#earlier">earlier</a>',
    ],
  ])('moves to %s', (_, rows, link) => {
    document.body.innerHTML = `<section><ul>${rows}</ul></section>`
    focusAfterRow(document.getElementById('row'))
    expect(document.activeElement?.outerHTML).toBe(link)
  })
})
