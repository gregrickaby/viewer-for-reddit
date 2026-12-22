// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { BottomTab } from '@/components/design/shell/bottom-tabs'

const { BottomBar } = await import('@/components/islands/bottom-bar')

const scrollTo = vi.fn()
let reduceMotion = false
let focusVisible = false

let report: IntersectionObserverCallback | null = null
let disconnected = false
class FakeObserver {
  // Next's links watch themselves with an observer that has options. Only the sentinel's has none.
  readonly mine: boolean
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.mine = !options
    if (this.mine) report = callback
  }
  observe() {}
  unobserve() {}
  disconnect() {
    if (this.mine) disconnected = true
  }
}

const TABS: BottomTab[] = [
  { href: '/home', label: 'Home', icon: 'home', current: true },
  { href: '/subreddits', label: 'Communities', icon: 'communities', current: false },
  { href: '/search', label: 'Search', icon: 'search', current: false },
  { href: '/saved', label: 'Saved', icon: 'saved', current: false },
  { href: '/user/greg', label: 'You', icon: 'you', current: false },
]

beforeEach(() => {
  report = null
  disconnected = false
  focusVisible = false
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo
  window.matchMedia = ((query: string) => ({
    matches: reduceMotion && query.includes('reduce'),
  })) as unknown as typeof window.matchMedia
  // happy-dom has no :focus-visible, so the tests say when keyboard focus is on a tab.
  const matches = Element.prototype.matches
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, query) {
    if (query === ':focus-visible') return focusVisible && this === document.activeElement
    return matches.call(this, query)
  })
})
afterEach(() => {
  cleanup()
  scrollTo.mockClear()
  reduceMotion = false
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** Whether the top 64px of the page is in view. */
function topInView(inView: boolean) {
  act(() =>
    report!([{ isIntersecting: inView } as IntersectionObserverEntry], {} as IntersectionObserver),
  )
}

/** Scrolls the window to `y` and tells the listeners. */
function scrollTo$(y: number) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
  act(() => {
    window.dispatchEvent(new Event('scroll'))
  })
}

const nav = () => document.querySelector('nav')!
const shrunk = () => nav().className.includes('shrunk')
const show = () => screen.getByRole('button', { name: 'Show tabs' })
const home = () => screen.getByRole('link', { name: 'Home' })

/** Past the top, with the bar shrunk and the window at `y`. */
function scrolledPast(y = 500) {
  render(<BottomBar tabs={TABS} />)
  topInView(false)
  scrollTo$(y)
}

describe('BottomBar', () => {
  it('shows the full bar with every tab as a link before any script decides', () => {
    render(<BottomBar tabs={TABS} />)
    expect(shrunk()).toBe(false)
    expect(screen.getAllByRole('link')).toHaveLength(5)
  })

  it('has a sentinel and disconnects its observer on unmount', () => {
    const { unmount } = render(<BottomBar tabs={TABS} />)
    expect(document.querySelector('span[aria-hidden]')!.className).toContain('sentinel')
    unmount()
    expect(disconnected).toBe(true)
  })

  it('shrinks once the top 64px scroll away, and is full again at the top', () => {
    render(<BottomBar tabs={TABS} />)
    topInView(false)
    expect(shrunk()).toBe(true)
    topInView(true)
    expect(shrunk()).toBe(false)
  })

  it('opens on the round button and moves focus to the current tab without scrolling', () => {
    scrolledPast()
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    fireEvent.click(show())
    expect(shrunk()).toBe(false)
    expect(document.activeElement).toBe(home())
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })
  })

  it('stays open while the reader scrolls up, then shrinks 64px down from the highest point', () => {
    scrolledPast(500)
    fireEvent.click(show())
    scrollTo$(300)
    scrollTo$(200)
    scrollTo$(250)
    expect(shrunk()).toBe(false)
    scrollTo$(263)
    expect(shrunk()).toBe(false)
    scrollTo$(264)
    expect(shrunk()).toBe(true)
  })

  it('shrinks again when the reader scrolls down 64px with nothing scrolled up first', () => {
    scrolledPast(500)
    fireEvent.click(show())
    scrollTo$(563)
    expect(shrunk()).toBe(false)
    scrollTo$(564)
    expect(shrunk()).toBe(true)
  })

  it('resets to the full bar at the top, not to an opened one', () => {
    scrolledPast()
    fireEvent.click(show())
    topInView(true)
    expect(shrunk()).toBe(false)
    topInView(false)
    expect(shrunk()).toBe(true)
  })

  it('listens to scroll only while the bar is open past the top', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const scrolls = () => add.mock.calls.filter(([type]) => type === 'scroll')
    render(<BottomBar tabs={TABS} />)
    expect(scrolls()).toHaveLength(0)
    topInView(false)
    expect(scrolls()).toHaveLength(0)
    fireEvent.click(show())
    expect(scrolls()).toHaveLength(1)
    expect(scrolls()[0]![2]).toMatchObject({ passive: true })
    topInView(true)
    expect(remove.mock.calls.some(([type]) => type === 'scroll')).toBe(true)
  })

  it("listens to a post's own scroller when the post scrolls on its own", () => {
    const root = document.createElement('div')
    root.setAttribute('data-scroll-root', '')
    root.style.overflowY = 'auto'
    document.body.append(root)
    render(<BottomBar tabs={TABS} />, { container: root })
    topInView(false)
    fireEvent.click(show())
    Object.defineProperty(root, 'scrollTop', { configurable: true, value: 100 })
    act(() => {
      root.dispatchEvent(new Event('scroll'))
    })
    Object.defineProperty(root, 'scrollTop', { configurable: true, value: 164 })
    act(() => {
      root.dispatchEvent(new Event('scroll'))
    })
    expect(shrunk()).toBe(true)
    root.remove()
  })

  it('does not shrink while keyboard focus is in the bar, and shrinks when it leaves', () => {
    scrolledPast(500)
    fireEvent.click(show())
    focusVisible = true
    scrollTo$(600)
    expect(shrunk()).toBe(false)
    act(() => {
      fireEvent.focusOut(home(), { relatedTarget: document.body })
    })
    expect(shrunk()).toBe(true)
  })

  it('stays open when focus moves from one tab to another', () => {
    scrolledPast(500)
    fireEvent.click(show())
    focusVisible = true
    scrollTo$(600)
    fireEvent.focusOut(home(), { relatedTarget: screen.getByRole('link', { name: 'Search' }) })
    expect(shrunk()).toBe(false)
  })

  it('does not shrink on focus leaving when nothing held it open', () => {
    scrolledPast(500)
    fireEvent.click(show())
    fireEvent.focusOut(home(), { relatedTarget: document.body })
    expect(shrunk()).toBe(false)
  })

  it('moves focus to the round button when it shrinks around a tab with focus that is not keyboard focus', () => {
    scrolledPast(500)
    fireEvent.click(show())
    expect(document.activeElement).toBe(home())
    scrollTo$(564)
    expect(shrunk()).toBe(true)
    expect(document.activeElement).toBe(show())
  })

  it('leaves focus alone when it shrinks and focus is elsewhere', () => {
    scrolledPast(500)
    fireEvent.click(show())
    const outside = document.createElement('button')
    document.body.append(outside)
    outside.focus()
    scrollTo$(564)
    expect(document.activeElement).toBe(outside)
    outside.remove()
  })

  it('scrolls to the top when the current tab is pressed, smoothly or at once', () => {
    render(<BottomBar tabs={TABS} />)
    const event = fireEvent.click(home())
    expect(event).toBe(false)
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' })
    reduceMotion = true
    fireEvent.click(home())
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' })
  })

  it.each(['metaKey', 'ctrlKey', 'shiftKey', 'altKey'])(
    'leaves a click with %s to the browser',
    (key) => {
      render(<BottomBar tabs={TABS} />)
      const notPrevented = fireEvent.click(home(), { [key]: true })
      expect(notPrevented).toBe(true)
      expect(scrollTo).not.toHaveBeenCalled()
    },
  )

  it('leaves a click with another button to the browser', () => {
    render(<BottomBar tabs={TABS} />)
    expect(fireEvent.click(home(), { button: 1 })).toBe(true)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('does not stop the other tabs', () => {
    render(<BottomBar tabs={TABS} />)
    expect(fireEvent.click(screen.getByRole('link', { name: 'Search' }))).toBe(true)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('works with no current tab', () => {
    render(<BottomBar tabs={TABS.map((tab) => ({ ...tab, current: false }))} />)
    topInView(false)
    fireEvent.click(show())
    expect(shrunk()).toBe(false)
  })
})
