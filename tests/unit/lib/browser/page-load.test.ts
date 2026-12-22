// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { pageLoadContext, trackPageState } from '@/lib/browser/page-load'

const KEY = 'page-state'

function navigation(type: string) {
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
    { type } as unknown as PerformanceEntry,
  ])
}

function hidden(value: boolean) {
  Object.defineProperty(document, 'hidden', { value, configurable: true })
  Object.defineProperty(document, 'visibilityState', {
    value: value ? 'hidden' : 'visible',
    configurable: true,
  })
}

function posts(count: number) {
  // A comment is an article too, and must not count.
  document.body.innerHTML = `<main>${'<article aria-labelledby="post-x-title"></article>'.repeat(count)}<article aria-labelledby="c-x-h"></article></main>`
}

let stop: (() => void) | undefined

beforeEach(() => {
  sessionStorage.clear()
  history.replaceState(null, '', '/home')
  hidden(false)
  posts(0)
  navigation('navigate')
})

afterEach(() => {
  stop?.()
  stop = undefined
  vi.useRealTimers()
  sessionStorage.clear()
  hidden(false)
})

describe('pageLoadContext', () => {
  it('reports the navigation type of this load', () => {
    navigation('reload')
    expect(pageLoadContext()).toEqual({ navigation: 'reload', previous: null })
  })

  it('reports no navigation type when the browser has no navigation entry', () => {
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([])
    expect(pageLoadContext().navigation).toBeNull()
  })

  it('reads the previous page once, then forgets it', () => {
    sessionStorage.setItem(
      KEY,
      JSON.stringify({
        path: '/home',
        end: 'visible',
        posts: 200,
        height: 122929,
        scrollY: 120000,
        at: 1_000,
      }),
    )

    expect(pageLoadContext(31_000).previous).toEqual({
      path: '/home',
      end: 'visible',
      posts: 200,
      height: 122929,
      scrollY: 120000,
      secondsAgo: 30,
    })
    expect(pageLoadContext(31_000).previous).toBeNull()
  })

  it('ignores a stored value it cannot read', () => {
    sessionStorage.setItem(KEY, '{not json')
    expect(pageLoadContext().previous).toBeNull()

    sessionStorage.setItem(KEY, JSON.stringify({ path: 5 }))
    expect(pageLoadContext().previous).toBeNull()

    sessionStorage.setItem(KEY, 'null')
    expect(pageLoadContext().previous).toBeNull()
  })

  it('works without session storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    expect(pageLoadContext().previous).toBeNull()
  })
})

describe('trackPageState', () => {
  it('records the page as visible when it starts, with its post count and height', () => {
    posts(3)
    stop = trackPageState()

    const state = JSON.parse(sessionStorage.getItem(KEY)!)
    expect(state).toMatchObject({ path: '/home', end: 'visible', posts: 3 })
    expect(typeof state.height).toBe('number')
    expect(typeof state.at).toBe('number')
  })

  it('marks a normal unload, so the next load can tell it from a crash', () => {
    stop = trackPageState()
    window.dispatchEvent(new Event('pagehide'))

    expect(pageLoadContext().previous).toMatchObject({ end: 'pagehide' })
  })

  it('keeps a normal unload when the page turns hidden after it, as WebKit does', () => {
    vi.useFakeTimers()
    stop = trackPageState()
    window.dispatchEvent(new Event('pagehide'))
    hidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    hidden(false)
    vi.advanceTimersByTime(10_000)

    expect(pageLoadContext().previous).toMatchObject({ end: 'pagehide' })
  })

  it('marks a page sent to the background, and visible again when it returns', () => {
    stop = trackPageState()

    hidden(true)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(JSON.parse(sessionStorage.getItem(KEY)!).end).toBe('hidden')

    hidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(JSON.parse(sessionStorage.getItem(KEY)!).end).toBe('visible')
  })

  it('keeps a page that loads in a background tab marked hidden', () => {
    hidden(true)
    stop = trackPageState()
    window.dispatchEvent(new Event('pageshow'))

    expect(JSON.parse(sessionStorage.getItem(KEY)!).end).toBe('hidden')
  })

  it('marks a page restored from the back-forward cache as visible again', () => {
    stop = trackPageState()
    window.dispatchEvent(new Event('pagehide'))
    window.dispatchEvent(new Event('pageshow'))

    expect(JSON.parse(sessionStorage.getItem(KEY)!).end).toBe('visible')
  })

  it('keeps the post count and path current while the page is visible', () => {
    vi.useFakeTimers()
    stop = trackPageState()

    posts(200)
    history.replaceState(null, '', '/m/two')
    vi.advanceTimersByTime(10_000)
    expect(JSON.parse(sessionStorage.getItem(KEY)!)).toMatchObject({ path: '/m/two', posts: 200 })
  })

  it('leaves a hidden page alone, so it still reads as hidden', () => {
    vi.useFakeTimers()
    stop = trackPageState()
    hidden(true)
    document.dispatchEvent(new Event('visibilitychange'))

    vi.advanceTimersByTime(30_000)
    expect(JSON.parse(sessionStorage.getItem(KEY)!).end).toBe('hidden')
  })

  it('stops recording once cleaned up', () => {
    vi.useFakeTimers()
    stop = trackPageState()
    stop()
    stop = undefined
    sessionStorage.clear()

    window.dispatchEvent(new Event('pagehide'))
    document.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(30_000)
    expect(sessionStorage.getItem(KEY)).toBeNull()
  })

  it('works without session storage', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    expect(() => {
      stop = trackPageState()
      window.dispatchEvent(new Event('pagehide'))
    }).not.toThrow()
  })
})
