// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const route = vi.hoisted(() => ({ pathname: '/r/pics/comments/abc/a_post' }))
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }))

const { PostStack } = await import('@/components/islands/post-stack')
const { useUnderPost } = await import('@/components/islands/post-open')

/** Every observer made: the strip's watches the empty view, `ScrollToTop`'s its sentinel. */
interface Observer {
  callback: IntersectionObserverCallback
  options: IntersectionObserverInit | undefined
  targets: Element[]
  disconnected: boolean
}
let observers: Observer[] = []
class FakeObserver {
  record: Observer
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.record = { callback, options, targets: [], disconnected: false }
    observers.push(this.record)
  }
  observe(target: Element) {
    this.record.targets.push(target)
  }
  disconnect() {
    this.record.disconnected = true
  }
}

let resized: Array<() => void> = []
class FakeResizeObserver {
  constructor(callback: () => void) {
    resized.push(callback)
  }
  observe() {}
  disconnect() {}
}

/** The strip's observer on its empty view, if it made one. */
const stripObserver = () => observers.find((observer) => observer.options?.root)

let coarse = true
let go: ReturnType<typeof vi.spyOn>

/** How much of the empty view a swipe shows, from 0 to 1. */
function inSight(ratio: number, { touch = true } = {}) {
  if (touch) document.querySelector('[data-post-stack]')!.dispatchEvent(new Event('touchstart'))
  act(() =>
    stripObserver()!.callback(
      [{ intersectionRatio: ratio } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  )
}

/** The strip's width with its styles: 800 for the empty view and the post, or 0 before they load. */
function setStripWidth(width: number) {
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, value: width })
}

/** A feed with a post opened over it, the way the layout renders the slot first in `<main>`. */
function open() {
  const opener = document.createElement('a')
  opener.href = '/r/pics/comments/abc/a_post'
  document.body.append(opener)
  opener.focus()
  const ui = () => (
    <main>
      <PostStack>
        <p>The post</p>
      </PostStack>
      <div id="feed">The feed</div>
    </main>
  )
  const view = render(ui())
  return {
    view,
    ui,
    opener,
    feed: view.container.querySelector<HTMLElement>('#feed')!,
    strip: view.container.querySelector<HTMLElement>('[data-post-stack]')!,
  }
}

beforeEach(() => {
  coarse = true
  observers = []
  resized = []
  route.pathname = '/r/pics/comments/abc/a_post'
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)' && coarse,
  }))
  setStripWidth(800)
  go = vi.spyOn(window.history, 'go').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
  delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('PostStack', () => {
  it('opens at the post, with the page under it on screen but out of reach', () => {
    const { feed, strip } = open()
    expect(strip.scrollLeft).toBe(800)
    expect(feed.inert).toBe(true)
    const content = strip.querySelector<HTMLElement>('[data-scroll-root]')!
    expect(content.textContent).toContain('The post')
    expect(document.activeElement).toBe(content)
  })

  it('has its own scroll-to-top button for the post', () => {
    const { strip } = open()
    const content = strip.querySelector('[data-scroll-root]')!
    expect(content.querySelector('button[aria-label="Scroll to top"]')).not.toBeNull()
  })

  it('goes back once a swipe lands on the empty view', () => {
    const { strip } = open()
    expect(stripObserver()?.targets).toEqual([strip.firstElementChild])
    expect(stripObserver()?.options).toMatchObject({ root: strip, threshold: 0.99 })
    inSight(0)
    inSight(0.6)
    expect(go).not.toHaveBeenCalled()
    inSight(1)
    expect(go).toHaveBeenCalledExactlyOnceWith(-1)
    inSight(1)
    expect(go).toHaveBeenCalledOnce()
  })

  it('waits for the strip to reach the post when its styles arrive late, instead of going back', () => {
    setStripWidth(0)
    const { strip } = open()
    inSight(1)
    expect(go).not.toHaveBeenCalled()
    setStripWidth(800)
    act(() => resized.forEach((callback) => callback()))
    expect(strip.scrollLeft).toBe(800)
    inSight(1)
    expect(go).toHaveBeenCalledOnce()
  })

  it('moves to the post when a fully shown empty view comes before any resize', () => {
    setStripWidth(0)
    const { strip } = open()
    setStripWidth(800)
    inSight(1)
    expect(strip.scrollLeft).toBe(800)
    expect(go).not.toHaveBeenCalled()
  })

  it('leaves the strip where the reader put it once it has reached the post', () => {
    const { strip } = open()
    strip.scrollLeft = 300
    act(() => resized.forEach((callback) => callback()))
    expect(strip.scrollLeft).toBe(300)
  })

  it('puts the post back when something other than a touch, like a script, scrolls to the empty view', () => {
    const { strip } = open()
    strip.scrollLeft = 0
    inSight(1, { touch: false })
    expect(go).not.toHaveBeenCalled()
    expect(strip.scrollLeft).toBe(800)
  })

  it("goes back past the post's own entries, such as a comment sort, to the page under it", () => {
    const urls = [
      '/home',
      '/r/pics/comments/abc/a_post',
      '/r/pics/comments/abc/a_post?sort=new',
      '/r/pics/comments/abc/a_post?sort=top',
    ].map((path) => ({ url: `${window.location.origin}${path}`, sameDocument: true }))
    vi.stubGlobal('navigation', { currentEntry: { index: 3 }, entries: () => urls })
    open()
    inSight(1)
    expect(go).toHaveBeenCalledExactlyOnceWith(-3)
  })

  it('stays open, where the reader was, when a comment search changes only the query', () => {
    const { view, ui, strip, feed } = open()
    const content = strip.querySelector<HTMLElement>('[data-scroll-root]')!
    content.scrollTop = 250
    // A search, then Back from it: the router renders the same path again.
    view.rerender(ui())
    expect(view.container.querySelector('[data-post-stack]')).toBe(strip)
    expect(content.scrollTop).toBe(250)
    expect(strip.scrollLeft).toBe(800)
    expect(feed.inert).toBe(true)
  })

  it('goes back past a comment search to the page under the post', () => {
    const urls = [
      '/home',
      '/r/pics/comments/abc/a_post',
      '/r/pics/comments/abc/a_post?q=fern#comments',
    ].map((path) => ({ url: `${window.location.origin}${path}`, sameDocument: true }))
    vi.stubGlobal('navigation', { currentEntry: { index: 2 }, entries: () => urls })
    open()
    inSight(1)
    expect(go).toHaveBeenCalledExactlyOnceWith(-2)
  })

  it('goes back one entry when the post is the first in its history', () => {
    vi.stubGlobal('navigation', { currentEntry: { index: 0 }, entries: () => [] })
    open()
    inSight(1)
    expect(go).toHaveBeenCalledExactlyOnceWith(-1)
  })

  it('comes back into view, ready to swipe again, when going back stays on the post', () => {
    const { strip } = open()
    inSight(1)
    strip.scrollLeft = 0
    window.history.replaceState(null, '', '/r/pics/comments/abc/a_post?sort=new')
    act(() => window.dispatchEvent(new PopStateEvent('popstate')))
    expect(strip.scrollLeft).toBe(800)
    inSight(1)
    expect(go).toHaveBeenCalledTimes(2)
  })

  it('stays put when going back leaves the post', () => {
    const { strip } = open()
    inSight(1)
    strip.scrollLeft = 0
    window.history.replaceState(null, '', '/home')
    act(() => window.dispatchEvent(new PopStateEvent('popstate')))
    expect(strip.scrollLeft).toBe(0)
  })

  it('tells the page under it to rest, but not the post itself', () => {
    function Probe({ id }: { id: string }) {
      return <i data-under={useUnderPost()} id={id} />
    }
    const view = render(
      <main>
        <Probe id="before" />
      </main>,
    )
    expect(view.container.querySelector('#before')!.getAttribute('data-under')).toBe('false')
    view.rerender(
      <main>
        <PostStack>
          <Probe id="inside" />
        </PostStack>
        <Probe id="before" />
      </main>,
    )
    expect(view.container.querySelector('#before')!.getAttribute('data-under')).toBe('true')
    expect(view.container.querySelector('#inside')!.getAttribute('data-under')).toBe('false')
    view.rerender(
      <main>
        <Probe id="before" />
      </main>,
    )
    expect(view.container.querySelector('#before')!.getAttribute('data-under')).toBe('false')
  })

  it('gives the page back, and focus to the link that opened it, when it closes', () => {
    const { view, feed, opener } = open()
    const observer = stripObserver()!
    view.unmount()
    expect(observer.disconnected).toBe(true)
    expect(feed.inert).toBe(false)
    expect(document.activeElement).toBe(opener)
  })

  it('leaves focus alone when the link that opened it is gone', () => {
    const { view, opener } = open()
    opener.remove()
    view.unmount()
    expect(document.activeElement).not.toBe(opener)
  })

  it('leaves a page that was already out of reach that way', () => {
    const { view, feed } = open()
    view.unmount()
    feed.inert = true
    const again = render(
      <main>
        <PostStack>
          <p>The post</p>
        </PostStack>
      </main>,
    )
    again.container.querySelector('main')!.append(feed)
    again.unmount()
    expect(feed.inert).toBe(true)
  })

  it('hides itself when the app moves to another page', () => {
    const { view, ui, feed } = open()
    route.pathname = '/r/pics'
    view.rerender(ui())
    expect(view.container.querySelector('[data-post-stack]')).toBeNull()
    expect(feed.inert).toBe(false)
  })

  it('with a mouse, leaves the page alone and never goes back by itself', () => {
    coarse = false
    const { feed, strip } = open()
    expect(strip.scrollLeft).toBe(0)
    expect(feed.inert).toBe(false)
    expect(stripObserver()).toBeUndefined()
    expect(document.activeElement).not.toBe(strip.querySelector('[data-scroll-root]'))
  })
})
