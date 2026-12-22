// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const route = { path: '/home' }
const loadRecentPosts = vi.fn()
vi.mock('next/navigation', () => ({ usePathname: () => route.path }))
vi.mock('@/app/actions/recent-box', () => ({ loadRecentPosts }))

const { RecentRefresh } = await import('@/components/islands/recent-refresh')

let cookie = ''
let top = 0

const answer = (text: string | null) => ({ ok: true, data: text && <p>{text}</p> })

/** The island beside a feed, as Home lays them out. */
const tree = (children: string | null, seen: string, stamp = 1) => (
  <div data-page-columns="">
    <div>
      <article>A post</article>
    </div>
    <div>
      <RecentRefresh seen={seen} stamp={stamp}>
        {children && <p>{children}</p>}
      </RecentRefresh>
    </div>
  </div>
)

/** Lets the frames pass that the island waits for before it changes the box. */
const frames = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)))

/** Leaves Home for a post, which remembers it, then goes back. */
async function openAndReturn(
  view: ReturnType<typeof render>,
  value: string,
  ui: () => ReturnType<typeof tree>,
) {
  route.path = '/r/pics/comments/abc/a_post'
  view.rerender(ui())
  cookie = value
  route.path = '/home'
  await act(async () => view.rerender(ui()))
  await frames()
}

beforeEach(() => {
  route.path = '/home'
  cookie = ''
  top = 0
  loadRecentPosts.mockReset()
  vi.spyOn(document, 'cookie', 'get').mockImplementation(() => cookie)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('RecentRefresh', () => {
  it('asks nothing when the box already matches what is remembered', async () => {
    cookie = 'rv_recent=tag.abc-s1'
    const view = render(tree('Server box', 'abc'))
    await openAndReturn(view, cookie, () => tree('Server box', 'abc'))
    expect(screen.getByText('Server box')).toBeTruthy()
    expect(loadRecentPosts).not.toHaveBeenCalled()
  })

  it('shows the box after Back from the first post, with one call', async () => {
    loadRecentPosts.mockResolvedValue(answer('New box'))
    const ui = () => tree(null, '')
    const view = render(ui())
    await openAndReturn(view, 'rv_recent=tag.abc', ui)
    expect(screen.getByText('New box')).toBeTruthy()

    await openAndReturn(view, 'rv_recent=tag.abc', ui)
    expect(loadRecentPosts).toHaveBeenCalledTimes(1)

    await openAndReturn(view, 'rv_recent=tag.def.abc', ui)
    expect(loadRecentPosts).toHaveBeenCalledTimes(2)
  })

  it("moves focus to the feed's heading when the box holding it is cleared", () => {
    const box = (shown: boolean) => (
      <div data-page-columns="">
        <div>
          <h1>Home</h1>
        </div>
        <div>
          <RecentRefresh seen={shown ? 'abc' : ''} stamp={shown ? 1 : 2}>
            {shown ? (
              <aside data-recent-posts="">
                <button type="button">Clear</button>
              </aside>
            ) : null}
          </RecentRefresh>
        </div>
      </div>
    )
    const view = render(box(true))
    screen.getByRole('button', { name: 'Clear' }).focus()
    view.rerender(box(false))
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Home' }))
  })

  it('asks nothing while the post is still open', () => {
    const view = render(tree(null, ''))
    route.path = '/r/pics/comments/abc/a_post'
    cookie = 'rv_recent=tag.abc'
    view.rerender(tree(null, ''))
    expect(loadRecentPosts).not.toHaveBeenCalled()
  })

  it('checks again when the browser restores the whole page', async () => {
    loadRecentPosts.mockResolvedValue(answer('New box'))
    render(tree(null, ''))
    cookie = 'rv_recent=tag.abc'
    await act(async () => {
      window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
    })
    await frames()
    expect(screen.getByText('New box')).toBeTruthy()
  })

  it.each([
    ['answers with a failure', () => Promise.resolve({ ok: false, error: {} })],
    ['drops', () => Promise.reject(new Error('offline'))],
  ])('leaves what was there when the call %s', async (_name, call) => {
    loadRecentPosts.mockImplementation(call)
    cookie = 'rv_recent=tag.abc'
    const ui = () => tree('Server box', 'abc')
    const view = render(ui())
    await openAndReturn(view, 'rv_recent=tag.def.abc', ui)
    await openAndReturn(view, cookie, ui)
    expect(screen.getByText('Server box')).toBeTruthy()
    expect(loadRecentPosts).toHaveBeenCalledTimes(1)
  })

  it('takes a new server render over its own box, so Clear empties it and it stays gone', async () => {
    loadRecentPosts.mockResolvedValue(answer('New box'))
    const empty = () => tree(null, '')
    const view = render(empty())
    await openAndReturn(view, 'rv_recent=tag.abc', empty)

    cookie = ''
    const cleared = () => tree(null, '', 2)
    view.rerender(cleared())
    expect(screen.queryByText('New box')).toBeNull()

    await openAndReturn(view, '', cleared)
    expect(screen.queryByText('New box')).toBeNull()
    expect(loadRecentPosts).toHaveBeenCalledTimes(1)
  })

  it('empties a box that is out of date once nothing is remembered, without a call', async () => {
    cookie = 'rv_recent=tag.abc'
    const ui = () => tree('Server box', 'abc')
    const view = render(ui())
    await openAndReturn(view, '', ui)
    expect(screen.queryByText('Server box')).toBeNull()
    expect(loadRecentPosts).not.toHaveBeenCalled()
  })

  it('waits for the feed to be back on screen, where the scroll is restored, to add the box', async () => {
    let visible = false
    const element = Element.prototype as { checkVisibility?: () => boolean }
    const before = element.checkVisibility
    element.checkVisibility = () => visible
    loadRecentPosts.mockResolvedValue(answer('New box'))
    const ui = () => tree(null, '')
    const view = render(ui())
    await openAndReturn(view, 'rv_recent=tag.abc', ui)
    expect(screen.queryByText('New box')).toBeNull()

    visible = true
    await frames()
    expect(screen.getByText('New box')).toBeTruthy()
    element.checkVisibility = before
  })

  it('keeps the post being read in place when the box appears', async () => {
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(900)
    vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => {
      // The feed narrows beside the box, and the post moves down.
      top = screen.queryByText('New box') ? 260 : 100
      return { top, bottom: top + 200 } as DOMRect
    })
    loadRecentPosts.mockResolvedValue(answer('New box'))
    const ui = () => tree(null, '')
    const view = render(ui())
    await openAndReturn(view, 'rv_recent=tag.abc', ui)
    expect(scrollBy).toHaveBeenCalledWith({ top: 160, behavior: 'instant' })
  })
})
