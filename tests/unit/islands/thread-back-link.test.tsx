// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

const { previousSnapshot, subscribe } = await import('@/components/islands/thread-back-link')

interface Entry {
  url: string | null
  sameDocument: boolean
}

const POST = '/r/aww/comments/abc/a_post'

/** A stand-in for `window.navigation`: the history entries and which one is current. */
function stubNavigation(entries: Entry[], current = entries.length - 1) {
  const navigation = Object.assign(new EventTarget(), {
    entries: () => entries.map((entry, index) => ({ ...entry, index })),
    currentEntry: { index: current },
  })
  vi.stubGlobal('navigation', navigation)
  return navigation
}

const here = (path: string, sameDocument = true): Entry => ({
  url: `${location.origin}${path}`,
  sameDocument,
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('previousSnapshot', () => {
  it('returns the page the post was opened from, as JSON', () => {
    stubNavigation([here('/home'), here(POST)])
    expect(JSON.parse(previousSnapshot('abc')!)).toEqual({
      label: 'Home',
      href: '/home',
      steps: 1,
    })
  })

  it('keeps the feed query in the link, and names a subreddit feed', () => {
    stubNavigation([here('/r/aww?sort=top&t=week'), here(POST)])
    expect(JSON.parse(previousSnapshot('abc')!)).toEqual({
      label: 'r/aww',
      href: '/r/aww?sort=top&t=week',
      steps: 1,
    })
  })

  it('skips entries the post added itself: a comment sort, the #comments jump, more replies', () => {
    stubNavigation([
      here('/home'),
      here(POST),
      here(`${POST}#comments`),
      here(`${POST}?sort=new`),
      here(`${POST}?sort=new&more=c1`),
    ])
    expect(previousSnapshot('abc')).toBe(JSON.stringify({ label: 'Home', href: '/home', steps: 4 }))
  })

  it('returns null when the post is the first page in the tab', () => {
    stubNavigation([here(`${POST}?sort=new`), here(POST)])
    expect(previousSnapshot('abc')).toBeNull()
  })

  it('returns null when the page before was loaded separately, as after a reload', () => {
    stubNavigation([here('/home', false), here(POST)])
    expect(previousSnapshot('abc')).toBeNull()
  })

  it('returns null when the page before is outside the app, has no address, or is not a named page', () => {
    for (const before of [
      { url: 'https://example.com/home', sameDocument: true },
      { url: null, sameDocument: true },
      here('/about'),
    ]) {
      stubNavigation([before, here(POST)])
      expect(previousSnapshot('abc')).toBeNull()
    }
  })

  it('returns null in a browser without the Navigation API or a current entry', () => {
    vi.stubGlobal('navigation', undefined)
    expect(previousSnapshot('abc')).toBeNull()

    stubNavigation([here('/home'), here(POST)], -1)
    vi.stubGlobal('navigation', { currentEntry: null })
    expect(previousSnapshot('abc')).toBeNull()
  })
})

describe('subscribe', () => {
  it('notifies on the next microtask when the current history entry changes', async () => {
    const navigation = stubNavigation([here('/home'), here(POST)])
    const onChange = vi.fn()
    const unsubscribe = subscribe(onChange)

    navigation.dispatchEvent(new Event('currententrychange'))
    expect(onChange).not.toHaveBeenCalled()
    await Promise.resolve()
    expect(onChange).toHaveBeenCalledOnce()

    unsubscribe()
    navigation.dispatchEvent(new Event('currententrychange'))
    await Promise.resolve()
    expect(onChange).toHaveBeenCalledOnce()
  })

  it('does nothing in a browser without the Navigation API', () => {
    vi.stubGlobal('navigation', undefined)
    const unsubscribe = subscribe(vi.fn())
    expect(() => unsubscribe()).not.toThrow()
  })
})
