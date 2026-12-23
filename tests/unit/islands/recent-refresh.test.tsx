// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const route = { path: '/home' }
const loadRecentPosts = vi.fn()
vi.mock('next/navigation', () => ({ usePathname: () => route.path }))
vi.mock('@/app/actions/recent-box', () => ({ loadRecentPosts }))

const { forgetRecentBox, RecentRefresh } = await import('@/components/islands/recent-refresh')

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
  forgetRecentBox()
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

  /** Home drawn from the same server render, with a post remembered since. */
  async function drawHome(stamp = 1) {
    const view = render(tree('Server box', '', stamp))
    await frames()
    return view
  }

  /** A call the test answers when it likes. */
  function held() {
    let answerWith!: (text: string) => void
    loadRecentPosts.mockReturnValueOnce(
      new Promise((resolve) => (answerWith = (text) => resolve(answer(text)))),
    )
    return (text: string) => act(async () => answerWith(text))
  }

  it('shows an answer that arrived after Home unmounted, without asking again', async () => {
    cookie = 'rv_recent=tag.abc'
    const reply = held()
    ;(await drawHome()).unmount()
    await reply('New box')

    await drawHome()
    expect(screen.getByText('New box')).toBeTruthy()
    expect(loadRecentPosts).toHaveBeenCalledTimes(1)
  })

  it('waits for the answer already on its way when Home is drawn again', async () => {
    cookie = 'rv_recent=tag.abc'
    const reply = held()
    ;(await drawHome()).unmount()
    await drawHome()
    await reply('New box')
    await frames()
    expect(screen.getByText('New box')).toBeTruthy()
    expect(loadRecentPosts).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['was refused', () => Promise.resolve({ ok: false, error: {} })],
    ['failed', () => Promise.reject(new Error('offline'))],
  ])('asks again on the next draw when the call %s', async (_name, call) => {
    cookie = 'rv_recent=tag.abc'
    loadRecentPosts.mockImplementationOnce(call).mockResolvedValue(answer('New box'))
    ;(await drawHome()).unmount()

    await drawHome()
    expect(screen.getByText('New box')).toBeTruthy()
    expect(loadRecentPosts).toHaveBeenCalledTimes(2)
  })

  it('asks for new ids, and never draws an older answer over theirs', async () => {
    cookie = 'rv_recent=tag.abc'
    const older = held()
    ;(await drawHome()).unmount()
    cookie = 'rv_recent=tag.def.abc'
    loadRecentPosts.mockResolvedValue(answer('Newer box'))
    const second = await drawHome()
    await older('Older box')
    await frames()
    expect(screen.getByText('Newer box')).toBeTruthy()
    second.unmount()

    await drawHome()
    expect(screen.getByText('Newer box')).toBeTruthy()
    expect(loadRecentPosts).toHaveBeenCalledTimes(2)
  })

  it('shows no box once the cookie is cleared, also on the next draw', async () => {
    cookie = 'rv_recent=tag.abc'
    loadRecentPosts.mockResolvedValue(answer('New box'))
    ;(await drawHome()).unmount()
    cookie = ''
    const second = await drawHome()
    expect(screen.queryByText('New box')).toBeNull()
    second.unmount()

    render(tree('Server box', ''))
    expect(screen.queryByText('New box')).toBeNull()
    expect(screen.queryByText('Server box')).toBeNull()
    expect(loadRecentPosts).toHaveBeenCalledTimes(1)
  })

  it('draws a newer server render over the box kept from the last one', async () => {
    cookie = 'rv_recent=tag.abc'
    loadRecentPosts.mockResolvedValue(answer('New box'))
    ;(await drawHome()).unmount()

    render(tree('Newer server box', 'abc', 2))
    await frames()
    expect(screen.getByText('Newer server box')).toBeTruthy()
    expect(screen.queryByText('New box')).toBeNull()
  })

  it('keeps a box for each server render, such as Home and its top sort', async () => {
    cookie = 'rv_recent=tag.abc'
    loadRecentPosts
      .mockResolvedValueOnce(answer('Home box'))
      .mockResolvedValueOnce(answer('Top box'))
    ;(await drawHome(1)).unmount()
    ;(await drawHome(2)).unmount()

    for (const [stamp, box] of [
      [1, 'Home box'],
      [2, 'Top box'],
    ] as const) {
      const view = await drawHome(stamp)
      expect(screen.getByText(box)).toBeTruthy()
      view.unmount()
    }
    expect(loadRecentPosts).toHaveBeenCalledTimes(2)
  })

  it('asks again on the next draw when an answer for remembered posts held no box', async () => {
    cookie = 'rv_recent=tag.abc'
    loadRecentPosts.mockResolvedValueOnce(answer(null)).mockResolvedValue(answer('New box'))
    const first = await drawHome()
    expect(screen.queryByText('Server box')).toBeNull()
    expect(loadRecentPosts).toHaveBeenCalledTimes(1)
    first.unmount()

    await drawHome()
    expect(screen.getByText('New box')).toBeTruthy()
    expect(loadRecentPosts).toHaveBeenCalledTimes(2)
  })

  it('lets go of a box over 30 minutes older than a newer render', async () => {
    cookie = 'rv_recent=tag.abc'
    loadRecentPosts.mockResolvedValue(answer('New box'))
    const old = Date.UTC(2026, 11, 22)
    const later = old + 30 * 60_000
    for (const stamp of [old, later, old, later + 1, old]) (await drawHome(stamp)).unmount()
    // Kept at 30 minutes apart, and asked for again once over.
    expect(loadRecentPosts).toHaveBeenCalledTimes(4)
  })
})
