// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { registerPullRead } from '@/lib/browser/pull-refresh'
import * as toasts from '@/lib/browser/toasts'

/** Reads what is on screen again; `apply` draws it. */
const read = vi.fn()
const apply = vi.fn()
let unregister: Array<() => void> = []
let offline = false
let pathname = '/home'
vi.mock('next/offline', () => ({ useOffline: () => offline }))
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

const { PullToRefresh } = await import('@/components/islands/pull-to-refresh')
const { useMarkPostOpen } = await import('@/components/islands/post-open')

function OpenPost() {
  useMarkPostOpen()
  return null
}

let standalone = true
let reducedMotion = false

beforeEach(() => {
  vi.useFakeTimers()
  standalone = true
  reducedMotion = false
  offline = false
  pathname = '/home'
  window.history.replaceState(null, '', '/home')
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('standalone')
      ? standalone
      : query.includes('reduced-motion')
        ? reducedMotion
        : false,
    addEventListener() {},
    removeEventListener() {},
  }))
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
  read.mockReset().mockResolvedValue({ error: null, apply })
  apply.mockReset()
  unregister = [registerPullRead(read, false)]
  document.body.innerHTML = ''
})

afterEach(() => {
  cleanup()
  for (const off of unregister) off()
  toasts.dismissAll()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function mount() {
  const main = document.createElement('main')
  main.innerHTML = '<p id="card">A post</p>'
  document.body.append(main)
  const view = render(<PullToRefresh />)
  return { ...view, card: main.querySelector('p')! }
}

function touch(target: Element, type: string, ...points: [number, number][]) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  const touches = points.map(([clientX, clientY]) => ({ clientX, clientY, target }))
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : touches })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

/** Drags one finger down from the top by `by` pixels; the feed moves half as far. */
function pull(target: Element, by: number, sideways = 0) {
  touch(target, 'touchstart', [100, 100])
  touch(target, 'touchmove', [100 + sideways / 2, 100 + by / 2])
  return touch(target, 'touchmove', [100 + sideways, 100 + by])
}

async function release(target: Element) {
  touch(target, 'touchend')
  await act(async () => {})
}

const gap = () => document.querySelector<HTMLElement>('[data-pull-gap]')

describe('pull to refresh', () => {
  it('follows the finger at half speed, then says to let go at 64px and stops at 96px', () => {
    const { card } = mount()
    pull(card, 80)
    expect(gap()!.textContent).toBe('Pull to refresh')
    expect(gap()!.style.height).toBe('40px')
    touch(card, 'touchmove', [100, 228])
    expect(gap()!.textContent).toBe('Let go to refresh')
    touch(card, 'touchmove', [100, 500])
    expect(gap()!.style.height).toBe('96px')
  })

  it('stops the browser scrolling under the pull', () => {
    const { card } = mount()
    expect(pull(card, 80).defaultPrevented).toBe(true)
  })

  it('reads once per pull, holds at 64px, then draws it, says Updated and closes', async () => {
    let finish!: (value: unknown) => void
    read.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { card } = mount()
    pull(card, 160)
    await release(card)
    expect(read).toHaveBeenCalledTimes(1)
    expect(gap()!.style.height).toBe('64px')
    expect(screen.getByRole('status').textContent).toBe('')

    // A second pull while one is running does nothing.
    pull(card, 160)
    await release(card)
    expect(read).toHaveBeenCalledTimes(1)
    expect(apply).not.toHaveBeenCalled()

    await act(async () => finish({ error: null, apply }))
    expect(apply).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status').textContent).toBe('Updated')
    expect(gap()!.textContent).toBe('Updated')
    await act(async () => vi.advanceTimersByTime(1300))
    expect(gap()).toBeNull()
  })

  it('does nothing when the finger is let go early', async () => {
    const { card } = mount()
    pull(card, 80)
    await release(card)
    await act(async () => vi.advanceTimersByTime(300))
    expect(read).not.toHaveBeenCalled()
    expect(gap()).toBeNull()
  })

  it('is cancelled by the browser taking the touch', async () => {
    const { card } = mount()
    pull(card, 160)
    touch(card, 'touchcancel')
    await act(async () => vi.advanceTimersByTime(300))
    expect(read).not.toHaveBeenCalled()
    expect(gap()).toBeNull()
  })

  it('leaves a sideways drag alone, which is swipe back', () => {
    const { card } = mount()
    const move = pull(card, 100, 140)
    expect(move.defaultPrevented).toBe(false)
    expect(gap()).toBeNull()
  })

  it('leaves an upward drag alone', () => {
    const { card } = mount()
    expect(pull(card, -100).defaultPrevented).toBe(false)
    expect(gap()).toBeNull()
  })

  it('starts only at the very top of the window', () => {
    const { card } = mount()
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 1 })
    pull(card, 160)
    expect(gap()).toBeNull()
  })

  it('uses the scroller of a post opened over the page, not the window', () => {
    const { card } = mount()
    window.history.replaceState(null, '', '/r/pics/comments/abc/title')
    const stack = document.createElement('div')
    stack.dataset.postStack = ''
    stack.innerHTML = '<div data-scroll-root style="overflow-y: auto"><p>Post</p></div>'
    document.querySelector('main')!.prepend(stack)
    render(<OpenPost />)
    const root = stack.firstElementChild as HTMLElement
    const text = root.firstElementChild!
    unregister.push(registerPullRead(read, true))
    // The page under the post is not what's being read.
    pull(card, 160)
    expect(gap()).toBeNull()

    Object.defineProperty(root, 'scrollTop', { configurable: true, value: 20 })
    pull(text, 160)
    expect(gap()).toBeNull()

    Object.defineProperty(root, 'scrollTop', { configurable: true, value: 0 })
    pull(text, 160)
    expect(root.contains(gap())).toBe(true)
  })

  it.each([
    ['a dialog is open', '<dialog open></dialog>'],
    ['a menu or sheet is open', '<div popover="auto" data-open></div>'],
  ])('does not start while %s', (_, html) => {
    const { card } = mount()
    document.body.insertAdjacentHTML('beforeend', html)
    const panel = document.querySelector<HTMLElement>('[data-open]')
    if (panel) vi.spyOn(panel, 'matches').mockReturnValue(true)
    pull(card, 160)
    expect(gap()).toBeNull()
  })

  it('does not start while someone is typing', () => {
    const { card } = mount()
    const field = document.createElement('textarea')
    document.body.append(field)
    field.focus()
    pull(card, 160)
    expect(gap()).toBeNull()
  })

  it('is off in a browser tab, where the browser has its own', () => {
    standalone = false
    const { card } = mount()
    expect(pull(card, 160).defaultPrevented).toBe(false)
    expect(gap()).toBeNull()
  })

  it('is on in an app installed on an iPhone', () => {
    standalone = false
    vi.stubGlobal('navigator', { standalone: true, onLine: true })
    const { card } = mount()
    pull(card, 160)
    expect(gap()).not.toBeNull()
  })

  it('does nothing where nothing on screen can be read again', () => {
    unregister.pop()!()
    const { card } = mount()
    expect(pull(card, 160).defaultPrevented).toBe(false)
    expect(gap()).toBeNull()
  })

  it('leaves a pinch-zoomed page to pan', () => {
    vi.stubGlobal('visualViewport', { scale: 2 })
    const { card } = mount()
    expect(pull(card, 160).defaultPrevented).toBe(false)
    expect(gap()).toBeNull()
  })

  it('lets go of the drag when a sheet opens under the finger', () => {
    const { card } = mount()
    touch(card, 'touchstart', [100, 100])
    document.body.insertAdjacentHTML('beforeend', '<dialog open></dialog>')
    touch(card, 'touchmove', [100, 260])
    expect(gap()).toBeNull()
  })

  it('closes a pull that was under way when a sheet opens', async () => {
    const { card } = mount()
    pull(card, 160)
    document.body.insertAdjacentHTML('beforeend', '<dialog open></dialog>')
    touch(card, 'touchmove', [100, 280])
    await release(card)
    await act(async () => vi.advanceTimersByTime(300))
    expect(read).not.toHaveBeenCalled()
    expect(gap()).toBeNull()
  })

  it('says nothing when the read ends in a redirect, such as signing out', async () => {
    const show = vi.spyOn(toasts, 'toast')
    read.mockRejectedValue(new Error('NEXT_REDIRECT'))
    const { card } = mount()
    pull(card, 160)
    await release(card)
    await act(async () => vi.advanceTimersByTime(300))
    expect(show).not.toHaveBeenCalled()
    expect(gap()).toBeNull()
    show.mockRestore()
  })

  it('gives up when a second finger lands', async () => {
    const { card } = mount()
    pull(card, 160)
    touch(card, 'touchmove', [100, 260], [200, 260])
    await release(card)
    await act(async () => vi.advanceTimersByTime(300))
    expect(read).not.toHaveBeenCalled()
    expect(gap()).toBeNull()
  })

  it('closes at once with reduced motion', async () => {
    reducedMotion = true
    const { card } = mount()
    pull(card, 80)
    await release(card)
    expect(gap()).toBeNull()
  })

  it('keeps the screen and says why when the read is refused', async () => {
    const show = vi.spyOn(toasts, 'toast')
    read.mockResolvedValue({ error: 'Reddit is rate-limiting us.', apply })
    const { card } = mount()
    pull(card, 160)
    await release(card)
    await act(async () => vi.advanceTimersByTime(300))
    expect(show).toHaveBeenCalledWith({ tone: 'error', message: 'Reddit is rate-limiting us.' })
    expect(apply).not.toHaveBeenCalled()
    expect(gap()).toBeNull()
    show.mockRestore()
  })

  it('never draws an answer that arrives after the connection dropped', async () => {
    const show = vi.spyOn(toasts, 'toast')
    let finish!: (value: unknown) => void
    read.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const view = mount()
    pull(view.card, 160)
    await release(view.card)
    offline = true
    view.rerender(<PullToRefresh />)
    await act(async () => vi.advanceTimersByTime(300))
    expect(show).toHaveBeenCalledTimes(1)
    expect(gap()).toBeNull()

    // The reader is still at the top, and was already told it failed.
    await act(async () => finish({ error: null, apply }))
    expect(apply).not.toHaveBeenCalled()
    expect(show).toHaveBeenCalledTimes(1)
    show.mockRestore()
  })

  it('drops an answer for a page the reader has left', async () => {
    let finish!: (value: unknown) => void
    read.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { card } = mount()
    pull(card, 160)
    await release(card)
    window.history.replaceState(null, '', '/r/pics')
    await act(async () => finish({ error: null, apply }))
    expect(apply).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('closes the gap, drawing nothing, when only the query changed mid-pull', async () => {
    let finish!: (value: unknown) => void
    read.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { card } = mount()
    pull(card, 160)
    await release(card)
    window.history.replaceState(null, '', '/home?sort=new')
    await act(async () => finish({ error: null, apply }))
    await act(async () => vi.advanceTimersByTime(300))
    expect(apply).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('')
    expect(gap()).toBeNull()
  })

  it('pays no mind to a post left behind on a hidden page', async () => {
    const { card } = mount()
    document.body.insertAdjacentHTML('beforeend', '<div hidden data-post-stack></div>')
    pull(card, 160)
    await release(card)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('reads only the post when one is open over a feed', async () => {
    const post = vi.fn(async () => ({ error: null, apply() {} }))
    unregister.push(registerPullRead(post, true))
    const { card } = mount()
    render(<OpenPost />)
    pull(card, 160)
    await release(card)
    expect(post).toHaveBeenCalledTimes(1)
    expect(read).not.toHaveBeenCalled()
  })
})

// The gap is above the feed, so the reader's place is counted with it until it goes.
describe('a reader who scrolls away while the gap is up', () => {
  const scrollTo = vi.fn()
  /** The gap's rendered height, when it is part way through a transition. */
  let midway: number | null

  beforeEach(() => {
    midway = null
    scrollTo.mockReset()
    vi.stubGlobal('scrollTo', scrollTo)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return midway ?? (Number.parseFloat(this.style.height) || 0)
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const advance = (ms: number) => act(async () => vi.advanceTimersByTime(ms))

  function scrollPage(y: number, target: EventTarget = document) {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
    act(() => {
      target.dispatchEvent(new Event('scroll'))
    })
  }

  /** A feed read and showing "Updated", with a link to tap. */
  async function updated() {
    const view = mount()
    const link = document.createElement('a')
    link.href = '#post'
    view.card.after(link)
    pull(view.card, 160)
    await release(view.card)
    expect(gap()!.textContent).toBe('Updated')
    return { ...view, link }
  }

  /** The same, a second later: the gap is on its way to 0. */
  async function closing() {
    const view = await updated()
    await advance(1000)
    expect(gap()!.style.height).toBe('0px')
    midway = 40
    return view
  }

  const click = (target: Element) =>
    act(() => {
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    })

  it('loses the gap once scrolling stops, with the content left where it is', async () => {
    await updated()
    scrollPage(200)
    await advance(100)
    scrollPage(300)
    await advance(100)
    expect(gap()).not.toBeNull()
    expect(scrollTo).not.toHaveBeenCalled()
    await advance(100)
    expect(gap()).toBeNull()
    // A position, not a distance: a browser that anchors the scroll itself isn't moved twice.
    expect(scrollTo.mock.calls).toEqual([[{ top: 236, behavior: 'instant' }]])
  })

  it('is left alone while a finger is still down', async () => {
    const { card } = await updated()
    touch(card, 'touchstart', [100, 400])
    scrollPage(300)
    await advance(2000)
    expect(gap()!.style.height).toBe('64px')
    expect(scrollTo).not.toHaveBeenCalled()
    touch(card, 'touchend')
    await advance(400)
    expect(gap()).toBeNull()
    expect(scrollTo.mock.calls).toEqual([[{ top: 236, behavior: 'instant' }]])
  })

  it('still closes when its time came mid-scroll and the reader scrolled back', async () => {
    await updated()
    for (let step = 0; step < 12; step++) {
      scrollPage(300)
      await advance(100)
    }
    scrollPage(30)
    await advance(600)
    expect(gap()).toBeNull()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('does not reopen a gap that began closing under a scroll within it', async () => {
    await updated()
    for (let step = 0; step < 9; step++) {
      scrollPage(30)
      await advance(100)
    }
    // The last event before the gap is due, and the scroll ends after it.
    scrollPage(30)
    await advance(110)
    expect(gap()!.style.height).toBe('0px')
    // Part way through the close, still taller than the scroll.
    midway = 50
    await advance(50)
    expect(gap()?.style.height ?? '0px').toBe('0px')
    midway = null
    await advance(600)
    expect(gap()).toBeNull()
  })

  it('keeps the gap while part of it is still in the scroll, then closes it as usual', async () => {
    await updated()
    scrollPage(30)
    await advance(300)
    expect(gap()).not.toBeNull()
    await advance(1100)
    expect(gap()).toBeNull()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('stops a close under way and takes off what is left of the gap', async () => {
    await closing()
    scrollPage(300)
    expect(gap()!.style.height).toBe('40px')
    await advance(200)
    expect(gap()).toBeNull()
    expect(scrollTo.mock.calls).toEqual([[{ top: 260, behavior: 'instant' }]])
  })

  it('loses the gap while the read is still on its way, and still hears the answer', async () => {
    let finish!: (value: unknown) => void
    read.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { card } = mount()
    pull(card, 160)
    await release(card)
    scrollPage(300)
    await advance(200)
    expect(gap()).toBeNull()
    await act(async () => finish({ error: null, apply }))
    expect(screen.getByRole('status').textContent).toBe('Updated')
    expect(gap()).toBeNull()
  })

  it.each([
    ['held open', updated, 236],
    ['closing', closing, 260],
  ])('takes the gap off the place it leaves when a link is opened, %s', async (_, open, top) => {
    const { link } = await open()
    scrollPage(300)
    click(link)
    expect(gap()).toBeNull()
    expect(scrollTo.mock.calls).toEqual([[{ top, behavior: 'instant' }]])
  })

  it('leaves from the top when the link is opened within the gap', async () => {
    const { link } = await updated()
    scrollPage(30)
    click(link)
    expect(gap()).toBeNull()
    expect(scrollTo.mock.calls).toEqual([[{ top: 0, behavior: 'instant' }]])
  })

  it('works on the scroller of a post on a touch screen, not on the window', async () => {
    window.history.replaceState(null, '', '/r/pics/comments/abc/title')
    const stack = document.createElement('div')
    stack.dataset.postStack = ''
    stack.innerHTML = '<div data-scroll-root style="overflow-y: auto"><p>Post</p></div>'
    const { card } = mount()
    card.parentElement!.prepend(stack)
    render(<OpenPost />)
    const root = stack.firstElementChild as HTMLElement
    root.checkVisibility = () => true
    const rootScrollTo = vi.fn()
    root.scrollTo = rootScrollTo
    unregister.push(registerPullRead(read, true))
    const text = root.firstElementChild!
    pull(text, 160)
    await release(text)
    expect(root.contains(gap())).toBe(true)

    // The page under the post scrolling says nothing about the post.
    scrollPage(300)
    await advance(200)
    expect(gap()).not.toBeNull()

    Object.defineProperty(root, 'scrollTop', { configurable: true, value: 200 })
    act(() => {
      root.dispatchEvent(new Event('scroll'))
    })
    await advance(200)
    expect(gap()).toBeNull()
    expect(rootScrollTo.mock.calls).toEqual([[{ top: 136, behavior: 'instant' }]])
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('holds a closing gap still under a finger, so a tap lands where it was aimed', async () => {
    const { link } = await closing()
    touch(link, 'touchstart', [100, 100])
    expect(gap()!.style.height).toBe('40px')
    expect(gap()!.className).not.toContain('settling')
    await advance(1000)
    expect(gap()!.style.height).toBe('40px')
    touch(link, 'touchend')
    // The tap's click comes before anything moves.
    expect(gap()!.style.height).toBe('40px')
    midway = null
    await advance(500)
    expect(gap()).toBeNull()
  })

  it.each(['touchend', 'touchcancel'])(
    'stays held until the last finger has gone, by %s',
    async (type) => {
      const { card, link } = await closing()
      /** One finger of several leaving: `left` are still down. */
      const lift = (target: Element, left: number) => {
        const event = new Event(type, { bubbles: true })
        Object.defineProperty(event, 'touches', { value: Array.from({ length: left }) })
        act(() => {
          target.dispatchEvent(event)
        })
      }
      touch(link, 'touchstart', [100, 100])
      touch(card, 'touchstart', [100, 100], [200, 200])
      lift(link, 1)
      await advance(1000)
      expect(gap()!.style.height).toBe('40px')
      lift(card, 0)
      midway = null
      await advance(500)
      expect(gap()).toBeNull()
    },
  )

  it('does not start closing under a finger', async () => {
    const { card } = await updated()
    touch(card, 'touchstart', [100, 100])
    await advance(2000)
    expect(gap()!.style.height).toBe('64px')
    touch(card, 'touchend')
    await advance(500)
    expect(gap()).toBeNull()
  })
})
