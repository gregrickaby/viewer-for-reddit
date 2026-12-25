// @vitest-environment happy-dom
import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const pollThreadLive = vi.fn()
vi.mock('@/app/actions/thread-live', () => ({ pollThreadLive }))
const cover = vi.hoisted(() => ({ underPost: false }))
vi.mock('@/components/islands/post-open', () => ({ useUnderPost: () => cover.underPost }))

const { Comment } = await import('@/components/design/comments/comment')
const { useMarkDeleted } = await import('@/components/islands/thread-me')
const { LiveBody, LiveComments, LiveCount, LiveThread, MAX_LIVE_COMMENTS, paceComments } =
  await import('@/components/islands/live-thread')

const cursor = { since: 100, seen: ['a'] }

const result = (texts: string[], extra: Record<string, unknown> = {}) => ({
  ok: true,
  data: {
    items: texts.map((text) => ({ id: text, createdUtc: 200, node: <li>{text}</li> })),
    cursor: { since: 200, seen: ['z'] },
    bodyHash: 'h2',
    body: null,
    numComments: 10,
    ...extra,
  },
})

const thread = () =>
  render(
    <LiveThread bodyHash="h1" cursor={cursor} id="abc123">
      <LiveBody>
        <p>1-0</p>
      </LiveBody>
      <LiveComments />
    </LiveThread>,
  )

const tick = (ms = 15_000) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  pollThreadLive.mockReset()
  cover.underPost = false
  vi.restoreAllMocks()
  delete (HTMLElement.prototype as { offsetHeight?: number }).offsetHeight
  delete (document.documentElement as { style?: unknown }).style
})

describe('LiveThread', () => {
  it('starts watching, and polls from the cursor the page rendered', async () => {
    pollThreadLive.mockResolvedValue(result([]))
    thread()
    expect(screen.getByText('Watching for new comments')).toBeTruthy()
    expect(pollThreadLive).not.toHaveBeenCalled()
    await tick()
    expect(pollThreadLive).toHaveBeenCalledWith({ id: 'abc123', cursor, bodyHash: 'h1' })
  })

  it('rests while a post is open over the page, and polls again once it closes', async () => {
    pollThreadLive.mockResolvedValue(result([]))
    cover.underPost = true
    const view = thread()
    await tick(60_000)
    expect(pollThreadLive).not.toHaveBeenCalled()
    cover.underPost = false
    view.rerender(
      <LiveThread bodyHash="h1" cursor={cursor} id="abc123">
        <LiveBody>
          <p>1-0</p>
        </LiveBody>
        <LiveComments />
      </LiveThread>,
    )
    await tick()
    expect(pollThreadLive).toHaveBeenCalledOnce()
  })

  it('shows new comments, and asks from the new cursor and body hash next time', async () => {
    pollThreadLive.mockResolvedValueOnce(result(['goal!'])).mockResolvedValue(result([]))
    thread()
    await tick()
    expect(screen.getByText('goal!')).toBeTruthy()
    await tick()
    expect(pollThreadLive).toHaveBeenLastCalledWith({
      id: 'abc123',
      cursor: { since: 200, seen: ['z'] },
      bodyHash: 'h2',
    })
  })

  const spread = () => ({
    ...result([]),
    data: {
      ...result([]).data,
      items: [210, 205, 200].map((createdUtc) => ({
        id: `at${createdUtc}`,
        createdUtc,
        node: <li>{`at${createdUtc}`}</li>,
      })),
    },
  })

  it('keeps the comments still queued when the page is left mid-playback', async () => {
    pollThreadLive.mockResolvedValueOnce(spread()).mockResolvedValue(result([]))
    const page = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <LiveThread bodyHash="h1" cursor={cursor} id="abc123">
          <LiveComments />
        </LiveThread>
      </Activity>
    )
    const view = render(page('visible'))
    await tick()
    expect(screen.queryByText('at210')).toBeNull()
    await act(async () => view.rerender(page('hidden')))
    await act(async () => view.rerender(page('visible')))
    expect(screen.getByText('at210')).toBeTruthy()
  })

  it('shows what is queued at once when the reader pauses', async () => {
    pollThreadLive.mockResolvedValueOnce(spread()).mockResolvedValue(result([]))
    thread()
    await tick()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    })
    expect(screen.getByText('at210')).toBeTruthy()
  })

  it('measures the stream when it grows without a render, so the next scroll is not too far', async () => {
    let grown: () => void = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          grown = callback
        }
        observe() {}
        disconnect() {}
      },
    )
    const scrollBy = vi.fn()
    vi.stubGlobal('scrollBy', scrollBy)
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
    Object.defineProperty(document.documentElement, 'style', { configurable: true, value: {} })
    let height = 100
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => height,
    })
    pollThreadLive.mockResolvedValueOnce(result(['goal!'])).mockResolvedValue(result([]))
    thread()
    height = 400
    act(() => grown())
    height = 450
    await tick()
    expect(scrollBy).toHaveBeenCalledWith(0, 50)
    vi.unstubAllGlobals()
  })

  const polled = (id: string) => {
    const base = result([])
    const node = (
      <li>
        <Comment
          author="fernfan"
          dateTime="2026-12-15T12:00:00.000Z"
          depth={0}
          id={id}
          permalink={`/r/PlantClinic/comments/abc/fern/${id}`}
          score={1}
          time="now"
        />
      </li>
    )
    return { ...base, data: { ...base.data, items: [{ id, createdUtc: 200, node }] } }
  }

  it('folds a polled comment from its header, one that arrives later included', async () => {
    pollThreadLive
      .mockResolvedValueOnce(polled('p1'))
      .mockResolvedValueOnce(polled('p2'))
      .mockResolvedValue(result([]))
    const { container } = thread()
    const click = (id: string) => fireEvent.click(container.querySelector(`#c-${id} > header`)!)
    const open = (id: string) =>
      container.querySelector<HTMLDetailsElement>(`#c-${id} > details`)!.open
    await tick()
    click('p1')
    expect(open('p1')).toBe(false)
    click('p1')
    expect(open('p1')).toBe(true)
    await tick()
    click('p2')
    expect(open('p2')).toBe(false)
    expect(open('p1')).toBe(true)
  })

  it('leaves the page where it is when a folded polled comment opens', async () => {
    const scrollBy = vi.fn()
    vi.stubGlobal('scrollBy', scrollBy)
    let grown: () => void = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          grown = callback
        }
        observe() {}
        disconnect() {}
      },
    )
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
    Object.defineProperty(document.documentElement, 'style', { configurable: true, value: {} })
    let height = 100
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => height,
    })
    pollThreadLive
      .mockResolvedValueOnce(polled('p1'))
      .mockResolvedValueOnce(polled('p2'))
      .mockResolvedValue(result([]))
    const { container } = thread()
    await tick()
    const header = container.querySelector('#c-p1 > header')!
    fireEvent.click(header)
    await tick(0)
    height = 400
    fireEvent.click(header)
    await tick(0)
    expect(scrollBy).not.toHaveBeenCalled()
    // The observer reports after the render.
    act(() => grown())
    height = 450
    await tick()
    expect(scrollBy).toHaveBeenCalledExactlyOnceWith(0, 50)
    vi.unstubAllGlobals()
  })

  it(`keeps only the newest ${MAX_LIVE_COMMENTS} new comments, and says so`, async () => {
    const texts = Array.from({ length: MAX_LIVE_COMMENTS + 5 }, (_, index) => `c${index}`)
    pollThreadLive.mockResolvedValueOnce(result(texts)).mockResolvedValue(result([]))
    thread()
    await tick()
    expect(screen.queryByText(/Showing the newest/)).toBeNull()
    await tick(14_000)
    expect(screen.getAllByRole('listitem')).toHaveLength(MAX_LIVE_COMMENTS)
    // Newest first: the oldest five are the ones gone.
    expect(screen.getByText('c0')).toBeTruthy()
    expect(screen.queryByText(`c${MAX_LIVE_COMMENTS + 4}`)).toBeNull()
    expect(
      screen.getByText(
        `Showing the newest ${MAX_LIVE_COMMENTS} new comments. Reload the page to see the rest.`,
      ),
    ).toBeTruthy()
  })

  it('polls at once when the reader comes back to a slowed-down thread', async () => {
    pollThreadLive.mockResolvedValue(result([]))
    thread()
    await tick(105_000)
    expect(pollThreadLive).toHaveBeenCalledTimes(3)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(pollThreadLive).toHaveBeenCalledTimes(4)
    // The pace restarts from the fast end: that poll was quiet, so the next is 30s away.
    await tick(29_000)
    expect(pollThreadLive).toHaveBeenCalledTimes(4)
    await tick(1_000)
    expect(pollThreadLive).toHaveBeenCalledTimes(5)
  })

  it('polls when the page is shown again, even without a visibilitychange', async () => {
    pollThreadLive.mockResolvedValue(result([]))
    thread()
    await act(async () => {
      window.dispatchEvent(new Event('pageshow'))
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    // The three events are one return.
    expect(pollThreadLive).toHaveBeenCalledTimes(1)
  })

  it('counts the comments Reddit reports, in the header and on the post', async () => {
    pollThreadLive.mockResolvedValue(result([], { numComments: 72 }))
    render(
      <LiveThread bodyHash="h1" cursor={cursor} id="abc123">
        <h2>
          <LiveCount initial={42} noun="comment" />
        </h2>
        <a href="#comments">
          <LiveCount hiddenClass="narrow" initial={42} noun="comment" />
        </a>
      </LiveThread>,
    )
    expect(screen.getByText('42 comments')).toBeTruthy()
    await tick()
    expect(screen.getByText('72 comments')).toBeTruthy()
    expect(screen.getByRole('link').textContent).toBe('72 comments')
  })

  it('swaps in an edited post body', async () => {
    pollThreadLive.mockResolvedValue(result([], { body: { node: <p>2-0</p> } }))
    thread()
    expect(screen.getByText('1-0')).toBeTruthy()
    await tick()
    expect(screen.queryByText('1-0')).toBeNull()
    expect(screen.getByText('2-0')).toBeTruthy()
  })

  it('adds comments as they arrive, even to a reader down the page', async () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
    pollThreadLive.mockResolvedValue(result(['goal!', 'and another']))
    thread()
    await tick()
    await tick(400)
    expect(screen.getByText('goal!')).toBeTruthy()
    expect(screen.getByText('and another')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /new comment/ })).toBeNull()
  })

  it('scrolls by what was added when the browser has no scroll anchoring', async () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
    const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    Object.defineProperty(document.documentElement, 'style', { configurable: true, value: {} })
    let height = 40
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => height,
    })
    pollThreadLive.mockResolvedValue(result(['goal!']))
    thread()
    height = 140
    await tick()
    expect(scrollBy).toHaveBeenCalledWith(0, 100)
  })

  it("scrolls the post's own scroller when the post scrolls on its own", async () => {
    const windowScroll = vi.spyOn(window, 'scrollBy').mockImplementation(() => {})
    Object.defineProperty(document.documentElement, 'style', { configurable: true, value: {} })
    let height = 40
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get: () => height,
    })
    pollThreadLive.mockResolvedValue(result(['goal!']))
    const scroller = vi.fn()
    render(
      <div
        data-scroll-root=""
        ref={(el) => {
          if (!el) return
          el.scrollBy = scroller
          el.scrollTop = 900
        }}
        style={{ overflowY: 'auto' }}
      >
        <LiveThread bodyHash="h1" cursor={cursor} id="abc123">
          <LiveComments />
        </LiveThread>
      </div>,
    )
    height = 140
    await tick()
    expect(scroller).toHaveBeenCalledWith(0, 100)
    expect(windowScroll).not.toHaveBeenCalled()
  })

  it("shows a poll's comments one at a time, oldest first, at the pace they were posted", async () => {
    pollThreadLive
      .mockResolvedValueOnce(
        result([], {
          items: [
            { id: 'c', createdUtc: 210, node: <li>third</li> },
            { id: 'b', createdUtc: 205, node: <li>second</li> },
            { id: 'a', createdUtc: 200, node: <li>first</li> },
          ],
        }),
      )
      .mockResolvedValue(result([]))
    thread()
    await tick()
    expect(screen.getByText('first')).toBeTruthy()
    expect(screen.queryByText('second')).toBeNull()
    await tick(5_000)
    expect(screen.getByText('second')).toBeTruthy()
    expect(screen.queryByText('third')).toBeNull()
    await tick(5_000)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'third',
      'second',
      'first',
    ])
  })

  it('pauses and resumes', async () => {
    pollThreadLive.mockResolvedValue(result([]))
    thread()
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByText('Not watching for new comments')).toBeTruthy()
    expect(screen.queryByText('Watching for new comments')).toBeNull()
    await tick(60_000)
    expect(pollThreadLive).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    await tick()
    expect(pollThreadLive).toHaveBeenCalledTimes(1)
  })

  it('says so in place of watching when Reddit keeps failing, and recovers on resume', async () => {
    pollThreadLive.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message: 'no' } })
    thread()
    await tick(600_000)
    expect(screen.getByRole('status').textContent).toBe(
      "Couldn't reach Reddit. Pause and resume to try again.",
    )
    expect(screen.queryByText('Watching for new comments')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('status').textContent).toBe('Not watching for new comments')
    pollThreadLive.mockResolvedValue(result(['back']))
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(screen.getByRole('status').textContent).toBe('Watching for new comments')
    await tick()
    expect(screen.getAllByText('back')[0]).toBeTruthy()
  })
})

describe('a session that has ended', () => {
  it('stops polling and says to sign in again', async () => {
    const message = 'Reddit needs you to sign in again.'
    pollThreadLive.mockResolvedValue({ ok: false, error: { code: 'SIGNED_OUT', message } })
    thread()
    await tick()
    expect(screen.getByRole('status').textContent).toBe(message)
    await tick(600_000)
    expect(pollThreadLive).toHaveBeenCalledOnce()
  })
})

describe('a streamed comment with something of the reader in it', () => {
  const streamed = (id: string) => (
    <li>
      <article id={`c-${id}`}>
        <details data-reply="">
          <summary>Reply</summary>
        </details>
        <textarea aria-label={`Reply to ${id}`} />
        <ol data-sending="" />
      </article>
    </li>
  )
  const stream = (ids: string[]) =>
    result([], {
      items: ids.map((id, index) => ({ id, createdUtc: 200 - index, node: streamed(id) })),
    })
  const page = (rendered: string[]) => (
    <section>
      <LiveThread bodyHash="h1" cursor={cursor} id="abc123">
        <LiveComments rendered={rendered} />
      </LiveThread>
      {rendered.map((id) => (
        <article data-testid={`page-${id}`} id={`c-${id}`} key={id}>
          <details data-reply="">
            <summary>Reply</summary>
          </details>
        </article>
      ))}
    </section>
  )

  async function setUp() {
    pollThreadLive.mockResolvedValueOnce(stream(['mine'])).mockResolvedValue(result([]))
    const view = render(page([]))
    await tick()
    await tick()
    const field = screen.getByLabelText<HTMLTextAreaElement>('Reply to mine')
    return { view, field, copy: field.closest('article')! }
  }
  /** Lets the observer and the listeners report. */
  const settle = () => act(() => vi.advanceTimersByTimeAsync(0))

  it.each([
    [
      'a draft',
      (copy: HTMLElement) =>
        fireEvent.input(copy.querySelector('textarea')!, { target: { value: 'Half' } }),
      (copy: HTMLElement) =>
        fireEvent.input(copy.querySelector('textarea')!, { target: { value: '' } }),
    ],
    [
      'an open box',
      (copy: HTMLElement) => (copy.querySelector('details')!.open = true),
      (copy: HTMLElement) => (copy.querySelector('details')!.open = false),
    ],
    [
      'a send on its way',
      (copy: HTMLElement) => copy.querySelector('ol')!.append(document.createElement('li')),
      (copy: HTMLElement) => copy.querySelector('ol')!.replaceChildren(),
    ],
  ])('stays in place of the page copy while it holds %s', async (_, hold, release) => {
    const { view, copy } = await setUp()
    hold(copy)
    view.rerender(page(['mine']))
    await settle()
    expect(copy.isConnected).toBe(true)
    expect(screen.getByTestId('page-mine').style.display).toBe('none')

    release(copy)
    await settle()
    expect(copy.isConnected).toBe(false)
    expect(screen.getByTestId('page-mine').style.display).toBe('')
  })

  it('hands focus to the page copy when it leaves', async () => {
    const { view, copy } = await setUp()
    copy.querySelector('summary')!.focus()
    view.rerender(page(['mine']))
    await settle()
    expect(document.activeElement).toBe(screen.getByTestId('page-mine').querySelector('summary'))
  })

  it('is not dropped by the cap while it holds a draft', async () => {
    const newer = Array.from({ length: MAX_LIVE_COMMENTS }, (_, index) => `n${index}`)
    pollThreadLive
      .mockResolvedValueOnce(stream(['mine']))
      .mockResolvedValueOnce(stream(newer))
      .mockResolvedValue(result([]))
    render(page([]))
    await tick()
    fireEvent.input(screen.getByLabelText('Reply to mine'), { target: { value: 'Half' } })
    await tick(60_000)
    expect(screen.getByLabelText('Reply to n0')).toBeTruthy()
    expect(screen.getByLabelText<HTMLTextAreaElement>('Reply to mine').value).toBe('Half')
  })
})

describe('a streamed comment the refreshed page draws', () => {
  it('leaves the stream, so it shows once, and the others stay', async () => {
    pollThreadLive.mockResolvedValueOnce(result(['mine', 'other'])).mockResolvedValue(result([]))
    const page = (rendered: string[]) => (
      <LiveThread bodyHash="h1" cursor={cursor} id="abc123">
        <LiveComments rendered={rendered} />
      </LiveThread>
    )
    const view = render(page([]))
    await tick()
    await tick()
    expect(screen.getByText('mine')).toBeTruthy()
    view.rerender(page(['mine']))
    expect(screen.queryByText('mine')).toBeNull()
    expect(screen.getByText('other')).toBeTruthy()
  })
})

describe('a page copy with replies behind a held streamed comment', () => {
  const held = (
    <li>
      <article id="c-mine">
        <textarea aria-label="Reply to mine" />
      </article>
    </li>
  )
  const page = (rendered: string[], replies: boolean) => (
    <section>
      <LiveThread bodyHash="h1" cursor={cursor} id="abc123">
        <LiveComments rendered={rendered} />
      </LiveThread>
      {rendered.includes('mine') ? (
        <article aria-label="Comment by me" data-testid="page-mine" id="c-mine">
          <details>
            <summary>Fold</summary>
            <p>the text</p>
            {replies ? (
              <ul>
                <li>
                  <article aria-label="Comment by you">my sent reply</article>
                </li>
              </ul>
            ) : null}
          </details>
        </article>
      ) : null}
    </section>
  )

  it('keeps the replies showing, and names the comment once', async () => {
    pollThreadLive
      .mockResolvedValueOnce(result([], { items: [{ id: 'mine', createdUtc: 200, node: held }] }))
      .mockResolvedValue(result([]))
    const view = render(page([], true))
    await tick()
    const field = screen.getByLabelText('Reply to mine')
    fireEvent.input(field, { target: { value: 'another' } })
    view.rerender(page(['mine'], true))
    await act(() => vi.advanceTimersByTimeAsync(0))
    const copy = screen.getByTestId('page-mine')
    expect(copy.style.display).toBe('')
    expect(copy.hasAttribute('data-replies-only')).toBe(true)
    expect(copy.querySelector('details')!.open).toBe(true)
    expect(copy.hasAttribute('aria-label')).toBe(false)
    expect(copy.getAttribute('role')).toBe('none')

    fireEvent.input(field, { target: { value: '' } })
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(copy.hasAttribute('data-replies-only')).toBe(false)
    expect(copy.getAttribute('aria-label')).toBe('Comment by me')
    expect(copy.hasAttribute('role')).toBe(false)
  })
})

describe('a streamed comment that left the page', () => {
  const view = (rendered: string[], extra?: React.ReactNode) => (
    <LiveThread bodyHash="h1" cursor={cursor} id="abc123">
      {extra}
      <LiveComments rendered={rendered} />
    </LiveThread>
  )

  it.each(['you deleted', 'a moderator removed'])(
    'stays gone when it is one %s after the page drew it',
    async () => {
      pollThreadLive.mockResolvedValueOnce(result(['mine'])).mockResolvedValue(result([]))
      const shown = render(view([]))
      await tick()
      shown.rerender(view(['mine']))
      shown.rerender(view([]))
      expect(screen.queryByText('mine')).toBeNull()
    },
  )

  it('never streams one the page drew before the poll brought it', async () => {
    pollThreadLive.mockResolvedValueOnce(result(['mine'])).mockResolvedValue(result([]))
    const shown = render(view(['mine']))
    shown.rerender(view([]))
    await tick()
    expect(screen.queryByText('mine')).toBeNull()
  })

  it('still streams one Reddit is slow to list', async () => {
    pollThreadLive.mockResolvedValueOnce(result(['slow'])).mockResolvedValue(result([]))
    const shown = render(view(['old']))
    await tick()
    shown.rerender(view(['old']))
    expect(screen.getByText('slow')).toBeTruthy()
  })

  it('leaves at once when you delete it before the page ever drew it', async () => {
    function Delete() {
      const markDeleted = useMarkDeleted()
      return <button onClick={() => markDeleted('t1_mine')}>delete</button>
    }
    pollThreadLive.mockResolvedValueOnce(result(['mine'])).mockResolvedValue(result([]))
    render(view([], <Delete />))
    await tick()
    fireEvent.click(screen.getByRole('button', { name: 'delete' }))
    expect(screen.queryByText('mine')).toBeNull()
  })
})

describe('a thread that stops being watched', () => {
  it('keeps what streamed in, stops polling and drops the status line', async () => {
    pollThreadLive.mockResolvedValueOnce(result(['goal!'])).mockResolvedValue(result([]))
    const view = (watching: boolean) => (
      <LiveThread bodyHash="h1" cursor={cursor} id="abc123" watching={watching}>
        <LiveComments />
      </LiveThread>
    )
    const shown = render(view(true))
    await tick()
    shown.rerender(view(false))
    await tick(600_000)
    expect(screen.getByText('goal!')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
    expect(pollThreadLive).toHaveBeenCalledOnce()
  })
})

describe('outside a LiveThread', () => {
  it('shows the server-rendered body, and no comments stream', () => {
    render(
      <>
        <LiveBody>
          <p>1-0</p>
        </LiveBody>
        <LiveComments />
      </>,
    )
    expect(screen.getByText('1-0')).toBeTruthy()
    expect(screen.queryByText('Watching for new comments')).toBeNull()
  })
})

describe('paceComments', () => {
  const at = (...times: number[]) =>
    paceComments(times.map((createdUtc, index) => ({ id: String(index), createdUtc, node: null })))

  it('keeps the gaps the comments were posted with', () => {
    expect(at(100, 101, 104)).toEqual([0, 1_000, 4_000])
  })

  it('squeezes a long stretch to fit before the next poll', () => {
    expect(at(0, 30, 60)).toEqual([0, 6_000, 12_000])
  })

  it('spaces comments posted in the same second', () => {
    expect(at(100, 100, 100)).toEqual([0, 400, 800])
  })

  it('tightens the spacing so a burst still fits', () => {
    const delays = at(...Array.from({ length: 60 }, () => 100))
    expect(delays.at(-1)).toBeLessThanOrEqual(12_000)
  })

  it('handles an empty poll', () => {
    expect(at()).toEqual([])
  })
})
