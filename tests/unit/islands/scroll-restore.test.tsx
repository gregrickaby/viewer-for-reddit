// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const route = vi.hoisted(() => ({ pathname: '/feed', search: '' }))
vi.mock('next/navigation', () => ({
  usePathname: () => route.pathname,
  useSearchParams: () => new URLSearchParams(route.search),
}))

const { ScrollRestore } = await import('@/components/islands/scroll-restore')

let view: ReturnType<typeof render>

function mount() {
  view = render(<ScrollRestore />)
  return view
}

/** React renders the route at `url`, the way Next commits a page after history moves. */
function commit(url: string) {
  const { pathname, search } = new URL(url, 'https://app.test')
  route.pathname = pathname
  route.search = search
  act(() => view.rerender(<ScrollRestore />))
}

/** A stand-in for `window.navigation` that moves between entries by key; each key is a path. */
function stubNavigation() {
  const navigation = Object.assign(new EventTarget(), {
    currentEntry: { key: 'feed', url: 'https://app.test/feed' },
  })
  vi.stubGlobal('navigation', navigation)
  return {
    /**
     * Fires `navigate` while the old entry is current, then switches entries.
     * The page commits too, unless `rendered` is false.
     */
    go(
      key: string,
      navigationType: 'push' | 'replace' | 'traverse',
      { rendered = true, url = `/${key}` } = {},
    ) {
      navigation.dispatchEvent(Object.assign(new Event('navigate'), { navigationType }))
      navigation.currentEntry = { key, url: `https://app.test${url}` }
      navigation.dispatchEvent(Object.assign(new Event('currententrychange'), { navigationType }))
      if (rendered) commit(url)
    },
  }
}

let frames: FrameRequestCallback[]
let scrollTo: ReturnType<typeof vi.fn>

/** Runs queued animation frames, including ones they queue, up to `limit`. */
function flushFrames(limit = 10) {
  for (let i = 0; i < limit && frames.length > 0; i++) {
    const queued = frames
    frames = []
    for (const frame of queued) frame(performance.now())
  }
}

function setScroll(y: number, height = 20_000) {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y })
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    value: height,
  })
}

beforeEach(() => {
  route.pathname = '/feed'
  route.search = ''
  frames = []
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame))
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = []
  })
  scrollTo = vi.fn()
  vi.stubGlobal('scrollTo', scrollTo)
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 650 })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ScrollRestore', () => {
  it('returns to where the feed was when going back', () => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    setScroll(400, 1_960)
    nav.go('feed', 'traverse')
    setScroll(0, 21_920)
    flushFrames()
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 10_960)
  })

  it('waits until the page is tall enough to scroll that far', () => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse')
    setScroll(0, 1_960)
    flushFrames(3)
    expect(scrollTo).not.toHaveBeenCalled()
    setScroll(0, 21_920)
    flushFrames()
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 10_960)
  })

  it('keeps the saved spot when a replace follows the return', () => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    setScroll(400, 1_960)
    nav.go('feed', 'traverse')
    nav.go('feed', 'replace')
    setScroll(0, 21_920)
    flushFrames()
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 10_960)
  })

  it('leaves new pages alone', () => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    flushFrames()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('leaves an entry it never saw alone', () => {
    const nav = stubNavigation()
    mount()
    nav.go('older', 'traverse')
    flushFrames()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('gives up when the page stays too short for two seconds', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(0)
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse')
    setScroll(0, 1_960)
    now.mockReturnValue(2_001)
    flushFrames()
    expect(frames).toHaveLength(0)
    expect(scrollTo).not.toHaveBeenCalled()
    now.mockRestore()
  })

  it('stops waiting once you scroll yourself', () => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse')
    setScroll(0, 1_960)
    flushFrames(2)
    window.dispatchEvent(new Event('touchstart'))
    setScroll(0, 21_920)
    flushFrames()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it.each(['keydown', 'pointerdown', 'wheel'])('stops waiting on %s', (type) => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse')
    setScroll(0, 1_960)
    window.dispatchEvent(new Event(type))
    setScroll(0, 21_920)
    flushFrames()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('drops a waiting restore when you open another page', () => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse')
    setScroll(0, 1_960)
    nav.go('other', 'push')
    setScroll(0, 21_920)
    flushFrames()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('keeps the saved spot when you leave before it is restored', () => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse')
    setScroll(0, 1_960)
    nav.go('older', 'traverse')
    nav.go('feed', 'traverse')
    setScroll(0, 21_920)
    flushFrames()
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 10_960)
  })

  it('waits for the feed to replace a long post before scrolling', () => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    setScroll(400, 30_000)
    nav.go('feed', 'traverse', { rendered: false })
    flushFrames(3)
    expect(scrollTo).not.toHaveBeenCalled()
    commit('/feed')
    setScroll(0, 21_920)
    flushFrames()
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 10_960)
  })

  it('matches the query too, such as a sort', () => {
    const nav = stubNavigation()
    mount()
    commit('/feed?sort=top')
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse', { rendered: false, url: '/feed?sort=top' })
    commit('/feed')
    flushFrames(3)
    expect(scrollTo).not.toHaveBeenCalled()
    commit('/feed?sort=top')
    flushFrames()
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 10_960)
  })

  it('matches an encoded path to the same route', () => {
    const nav = stubNavigation()
    mount()
    commit('/r/caf%C3%A9')
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse', { rendered: false, url: '/r/caf%C3%A9' })
    route.pathname = '/r/café'
    act(() => view.rerender(<ScrollRestore />))
    flushFrames()
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 10_960)
  })

  it('still compares a path with a malformed escape', () => {
    const nav = stubNavigation()
    mount()
    commit('/r/100%')
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse', { url: '/r/100%' })
    flushFrames()
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 10_960)
  })

  it('saves the new spot after a restore, for the next return', () => {
    const nav = stubNavigation()
    mount()
    setScroll(10_960)
    nav.go('post', 'push')
    nav.go('feed', 'traverse')
    flushFrames()
    setScroll(15_000)
    nav.go('post', 'traverse')
    nav.go('feed', 'traverse')
    flushFrames()
    expect(scrollTo).toHaveBeenLastCalledWith(0, 15_000)
  })

  it('does nothing without the Navigation API', () => {
    vi.stubGlobal('navigation', undefined)
    expect(() => mount()).not.toThrow()
  })

  it('stops listening when it unmounts', () => {
    const nav = stubNavigation()
    const { unmount } = mount()
    setScroll(10_960)
    nav.go('post', 'push')
    unmount()
    nav.go('feed', 'traverse', { rendered: false })
    flushFrames()
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
