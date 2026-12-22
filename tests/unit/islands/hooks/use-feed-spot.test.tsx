// @vitest-environment happy-dom
import { useEffect, useRef } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const replace = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))

const KEY = 'feed-spot'
const NOW = 1_800_000_000_000

/** A fresh copy of the hook each test: it checks for a reload once per document. */
async function load() {
  vi.resetModules()
  return import('@/components/islands/hooks/use-feed-spot')
}

type Module = Awaited<ReturnType<typeof load>>

/** What the hook last returned: true while the feed waits to be replaced. */
let restoring: { current: boolean } = { current: false }

/** The island's appended list with posts `ids`, after a server page that ends at `t3_a`. */
function Feed({
  hook,
  ids,
  enabled = true,
  server = [],
  empty = false,
}: {
  hook: Module
  ids: string[]
  enabled?: boolean
  /** Posts on the server-rendered page, above the appended list. */
  server?: string[]
  /** The feed's "Nothing here yet" notice. */
  empty?: boolean
}) {
  const list = useRef<HTMLOListElement>(null)
  const result = hook.useFeedSpot({
    after: 't3_a',
    count: 25,
    enabled,
    href: (after, count) => `/home?after=${after}&count=${count}`,
    list,
  })
  useEffect(() => {
    restoring = result
  })
  return (
    <section>
      <header>Site</header>
      <ol>
        {server.map((id) => (
          <li data-fullname={`t3_${id}`} key={id}>
            {id}
          </li>
        ))}
      </ol>
      {empty ? <div data-feed-empty>Nothing here yet</div> : null}
      <ol ref={list}>
        {ids.map((id) => (
          <li data-fullname={`t3_${id}`} key={id}>
            {id}
          </li>
        ))}
      </ol>
    </section>
  )
}

/** A feed with no appended list yet, as before the first page loads more. */
function FirstPage({ hook }: { hook: Module }) {
  hook.useFeedSpot({
    after: 't3_a',
    count: 25,
    enabled: true,
    href: (after, count) => `/home?after=${after}&count=${count}`,
    list: { current: null },
  })
  return null
}

/** Makes the page's document load look like `type` at `url`. */
function navigation(type: string, url = 'https://app.test/home') {
  vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
    { name: url, type } as PerformanceNavigationTiming,
  ])
}

function saved(spot: Record<string, unknown>) {
  sessionStorage.setItem(KEY, JSON.stringify({ at: NOW - 60_000, path: '/home', ...spot }))
}

let frames: FrameRequestCallback[]
function flushFrames(limit = 20) {
  for (let i = 0; i < limit && frames.length > 0; i++) {
    const queued = frames
    frames = []
    for (const frame of queued) frame(performance.now())
  }
}

/**
 * Lays the posts out as the page does: 100px cards with a 9px gap, header at 0, and post `id`
 * starting `top` pixels below it. Hit testing finds that post, or nothing when `id` is null.
 */
function topOfScreen(id: string | null, top = 0) {
  const find = () => (id ? document.querySelector(`[data-fullname="t3_${id}"]`) : null)
  vi.spyOn(HTMLLIElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLLIElement,
  ) {
    const target = find()
    const siblings = [...this.parentElement!.children]
    const start = top + (siblings.indexOf(this) - siblings.indexOf(target ?? this)) * 109
    return { top: start, bottom: start + 100 } as DOMRect
  })
  vi.spyOn(document, 'elementFromPoint').mockImplementation(() => find())
}

/** Next commits the restored route: its URL, then its posts. */
function commit(view: ReturnType<typeof render>, hook: Module, ids: string[], empty = false) {
  window.history.replaceState(null, '', '/home?after=t3_abc&count=60')
  view.rerender(<Feed empty={empty} hook={hook} ids={ids} />)
}

let scrollIntoView: ReturnType<typeof vi.spyOn>
let scrollTo: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  window.history.replaceState(null, '', '/home')
  frames = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback)
    return frames.length
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = []
  })
  scrollIntoView = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
  scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  sessionStorage.clear()
  replace.mockReset()
  vi.useRealTimers()
})

describe('useFeedSpot restore', () => {
  it('goes back to the page that starts at the saved post after a reload', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    render(<Feed hook={hook} ids={['b']} />)

    expect(replace).toHaveBeenCalledWith('/home?after=t3_abc&count=60', { scroll: false })
  })

  it('scrolls to the saved post once the restored page is on screen', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    // The reloaded page can hold the post too, once its feed loads another page.
    const view = render(<Feed hook={hook} ids={['xyz']} server={['a']} />)
    flushFrames(3)
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(restoring.current).toBe(true)

    // A busy listing can move the post down a place.
    commit(view, hook, ['c', 'xyz'])
    flushFrames()
    expect(scrollIntoView).toHaveBeenCalledOnce()
    expect(scrollIntoView.mock.contexts[0]).toHaveProperty('dataset.fullname', 't3_xyz')
    expect(restoring.current).toBe(false)
  })

  it('goes to the top of the restored page when the saved post is gone', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    const view = render(<Feed hook={hook} ids={['b']} />)
    commit(view, hook, ['c', 'd'])
    flushFrames()
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
  })

  it('waits until the restored page has posts', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    const view = render(<Feed hook={hook} ids={['b']} />)
    commit(view, hook, [])
    flushFrames(3)
    expect(scrollTo).not.toHaveBeenCalled()
    commit(view, hook, ['xyz'])
    flushFrames()
    expect(scrollIntoView).toHaveBeenCalledOnce()
  })

  it('restores after the browser brings the tab back through history', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('back_forward')
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).toHaveBeenCalledOnce()
  })

  it('restores only once per document, not each time the feed is shown again', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    render(<Feed hook={hook} ids={['b']} />)
    cleanup()
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).toHaveBeenCalledOnce()
  })

  it('restores when iOS brings back a killed page as a plain navigation', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('navigate')
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).toHaveBeenCalledOnce()
  })

  it('skips a prerendered page', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('prerender')
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('skips a page without navigation timing', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([])
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('does nothing after a reload with no saved spot', async () => {
    const hook = await load()
    navigation('reload')
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('ignores a spot saved on another feed', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, path: '/r/pics', post: 't3_xyz' })
    navigation('reload')
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('ignores a stale spot', async () => {
    const hook = await load()
    saved({ after: 't3_abc', at: NOW - hook.MAX_AGE_MS - 1, count: 60, post: 't3_xyz' })
    navigation('reload')
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('ignores a spot that is not a valid cursor', async () => {
    const hook = await load()
    saved({ after: '../api', count: 60, post: 't3_xyz' })
    navigation('reload')
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('ignores a spot that is not JSON', async () => {
    const hook = await load()
    sessionStorage.setItem(KEY, '{not json')
    navigation('reload')
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('ignores a reload of another page followed by a move to this feed', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload', 'https://app.test/r/pics/comments/xyz/post/')
    render(<Feed hook={hook} ids={['b']} />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('skips feeds it does not track', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    render(<Feed enabled={false} hook={hook} ids={['b']} />)
    expect(replace).not.toHaveBeenCalled()
  })

  it('works without sessionStorage, as in a private window that throws', async () => {
    const hook = await load()
    navigation('reload')
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError')
    })
    topOfScreen('c')
    render(<Feed hook={hook} ids={['b', 'c']} />)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
      vi.runAllTimers()
    })
    expect(replace).not.toHaveBeenCalled()
  })

  it('goes back to the first page as soon as the restored page comes back empty', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    const view = render(<Feed hook={hook} ids={['b']} />)
    commit(view, hook, [], true)
    replace.mockClear()
    flushFrames(1)
    expect(replace).toHaveBeenCalledWith('/home')
    expect(restoring.current).toBe(false)
  })

  it('stays on a restored page that is only slow, when time runs out', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    const view = render(<Feed hook={hook} ids={['b']} />)
    commit(view, hook, [])
    replace.mockClear()
    vi.spyOn(performance, 'now').mockReturnValue(Number.MAX_SAFE_INTEGER)
    flushFrames()
    expect(replace).not.toHaveBeenCalled()
    expect(restoring.current).toBe(false)
  })

  it('gives up quietly when the restored page never arrives', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    render(<Feed hook={hook} ids={['xyz']} />)
    vi.spyOn(performance, 'now').mockReturnValue(Number.MAX_SAFE_INTEGER)
    flushFrames()
    expect(frames).toHaveLength(0)
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(replace).toHaveBeenCalledOnce()
    expect(restoring.current).toBe(false)
  })

  it('stops waiting once the reader scrolls on their own', async () => {
    const hook = await load()
    saved({ after: 't3_abc', count: 60, post: 't3_xyz' })
    navigation('reload')
    const view = render(<Feed hook={hook} ids={['b']} />)
    window.dispatchEvent(new Event('touchstart'))
    commit(view, hook, ['xyz'])
    flushFrames()
    expect(scrollIntoView).not.toHaveBeenCalled()
  })
})

describe('useFeedSpot save', () => {
  function stored() {
    const raw = sessionStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null
  }

  async function scrolled(top: string | null, ids = ['b', 'c', 'd'], offset = 0) {
    const hook = await load()
    navigation('navigate')
    topOfScreen(top, offset)
    render(<Feed hook={hook} ids={ids} />)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
      window.dispatchEvent(new Event('scroll'))
      vi.runAllTimers()
    })
  }

  it('saves the post at the top of the screen with the cursor just before it', async () => {
    await scrolled('c')
    expect(stored()).toEqual({
      after: 't3_b',
      at: NOW + 500,
      count: 26,
      path: '/home',
      post: 't3_c',
    })
  })

  it('saves the post under the header when a card gap is at the point below it', async () => {
    // Post b ends 20px below the header and c starts 29px below it, so 8px down is not the gap
    // but 20px is, and b still shows enough to be the post at the top.
    await scrolled('c', ['b', 'c', 'd'], 29)
    expect(stored()).toMatchObject({ after: 't3_a', count: 25, post: 't3_b' })
  })

  it('does not save a post with only a sliver showing under the header', async () => {
    // Post b ends 4px below the header, so c, which starts 13px below it, is the post at the top.
    await scrolled('c', ['b', 'c', 'd'], 13)
    expect(stored()).toMatchObject({ after: 't3_b', count: 26, post: 't3_c' })
  })

  it('skips posts that have no layout box', async () => {
    vi.spyOn(HTMLLIElement.prototype, 'getClientRects').mockImplementation(function (
      this: HTMLLIElement,
    ) {
      return (this.dataset.fullname === 't3_b' ? [] : [{}]) as unknown as DOMRectList
    })
    await scrolled('b', ['b', 'c', 'd'])
    expect(stored()).toMatchObject({ post: 't3_c' })
  })

  it("uses the server page's cursor for the first appended post", async () => {
    await scrolled('b')
    expect(stored()).toMatchObject({ after: 't3_a', count: 25, post: 't3_b' })
  })

  it('keeps the query, so a sorted feed restores to the same sort', async () => {
    window.history.replaceState(null, '', '/r/pics?sort=new')
    await scrolled('c')
    expect(stored()).toMatchObject({ path: '/r/pics?sort=new' })
  })

  it('clears the spot when the reader is back on the server-rendered page', async () => {
    sessionStorage.setItem(KEY, '{}')
    vi.spyOn(HTMLOListElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 400,
    } as DOMRect)
    await scrolled(null)
    expect(stored()).toBeNull()
  })

  it('clears the spot when the reader is on a first page with nothing appended', async () => {
    const hook = await load()
    sessionStorage.setItem(KEY, '{}')
    navigation('navigate')
    render(<FirstPage hook={hook} />)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
      vi.runAllTimers()
    })
    expect(stored()).toBeNull()
  })

  it('keeps the last spot when something covers the posts, such as an open menu', async () => {
    const menu = document.createElement('div')
    document.body.append(menu)
    await scrolled('c')
    sessionStorage.setItem(KEY, '{}')
    vi.spyOn(document, 'elementFromPoint').mockImplementation(() => menu)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
      vi.runAllTimers()
    })
    expect(stored()).toEqual({})
  })

  it('saves right away when the tab goes to the background', async () => {
    const hook = await load()
    navigation('navigate')
    topOfScreen('d')
    render(<Feed hook={hook} ids={['b', 'c', 'd']} />)
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(stored()).toMatchObject({ after: 't3_c', count: 27, post: 't3_d' })
  })

  it('ignores the tab coming back into view', async () => {
    const hook = await load()
    navigation('navigate')
    topOfScreen('d')
    render(<Feed hook={hook} ids={['b', 'c', 'd']} />)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(stored()).toBeNull()
  })

  it('saves nothing on feeds it does not track', async () => {
    const hook = await load()
    navigation('navigate')
    topOfScreen('c')
    render(<Feed enabled={false} hook={hook} ids={['b', 'c']} />)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
      vi.runAllTimers()
    })
    expect(stored()).toBeNull()
  })

  it('stops saving once the feed is gone', async () => {
    const hook = await load()
    navigation('navigate')
    topOfScreen('c')
    render(<Feed hook={hook} ids={['b', 'c']} />)
    window.dispatchEvent(new Event('scroll'))
    cleanup()
    vi.runAllTimers()
    window.dispatchEvent(new Event('scroll'))
    vi.runAllTimers()
    expect(stored()).toBeNull()
  })
})
