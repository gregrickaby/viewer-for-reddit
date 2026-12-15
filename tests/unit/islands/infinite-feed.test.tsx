// @vitest-environment happy-dom
import { Suspense, use, type ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { MoreFeedRequest } from '@/lib/feed-more'

const loadMoreFeed = vi.fn()
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }))

interface Observer {
  callback: IntersectionObserverCallback
  options?: IntersectionObserverInit
  disconnected: boolean
}
const observers: Observer[] = []
class FakeObserver {
  observer: Observer
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.observer = { callback, options, disconnected: false }
    observers.push(this.observer)
  }
  observe() {}
  disconnect() {
    this.observer.disconnected = true
  }
}

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    onNavigate,
  }: {
    href: string
    children: ReactNode
    onNavigate?: () => void
  }) => (
    <a href={href} onClick={onNavigate}>
      {children}
    </a>
  ),
  useLinkStatus: () => ({ pending: false }),
}))

const { InfiniteFeed, MAX_PAGES } = await import('@/components/islands/infinite-feed')

const request: MoreFeedRequest = {
  source: { type: 'home' },
  sort: 'best',
  t: 'week',
  after: 't3_a',
  count: 25,
  showSubreddit: true,
}

function Feed() {
  return <InfiniteFeed base="/r/pics" defaultSort="best" request={request} />
}

/** Scrolls the sentinel into range on the newest live observer. */
async function scrollToEnd() {
  const live = observers.filter((observer) => !observer.disconnected).at(-1)!
  await act(async () =>
    live.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  )
}

beforeEach(() => {
  observers.length = 0
  vi.stubGlobal('IntersectionObserver', FakeObserver)
})
afterEach(() => {
  cleanup()
  loadMoreFeed.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  sessionStorage.clear()
})

describe('InfiniteFeed', () => {
  it('waits until the sentinel is near, then appends the server-rendered page', async () => {
    loadMoreFeed.mockResolvedValue({
      ok: true,
      data: { items: <li>second page</li>, after: 't3_b' },
    })
    render(<Feed />)
    expect(loadMoreFeed).not.toHaveBeenCalled()

    await scrollToEnd()
    expect(loadMoreFeed).toHaveBeenCalledWith({ ...request, after: 't3_a', count: 25 })
    expect(screen.getByText('second page')).toBeTruthy()

    await scrollToEnd()
    expect(loadMoreFeed).toHaveBeenLastCalledWith({ ...request, after: 't3_b', count: 50 })
  })

  it('loads nothing while a reload waits to restore the reader to a later page', async () => {
    window.history.replaceState(null, '', '/r/pics')
    sessionStorage.setItem(
      'feed-spot',
      JSON.stringify({ path: '/r/pics', after: 't3_x', count: 30, post: 't3_y', at: Date.now() }),
    )
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([
      { name: `${location.origin}/r/pics`, type: 'reload' } as PerformanceNavigationTiming,
    ])
    // The reload check runs once per document, so this needs a fresh copy of the hook.
    vi.resetModules()
    const { InfiniteFeed: Fresh } = await import('@/components/islands/infinite-feed')
    render(<Fresh base="/r/pics" defaultSort="best" request={request} />)
    await scrollToEnd()
    expect(loadMoreFeed).not.toHaveBeenCalled()
  })

  it('starts loading posts 2000px ahead, so a fast flick rarely reaches the end', () => {
    render(<Feed />)
    expect(observers.at(-1)!.options?.rootMargin).toBe('0px 0px 2000px 0px')
  })

  it('keeps 1000px for shorter rows, so a short first page waits for a scroll', () => {
    render(
      <InfiniteFeed
        base="/search"
        defaultSort="best"
        request={{ ...request, source: { type: 'search', q: 'cats', tab: 'communities' } }}
      />,
    )
    expect(observers.at(-1)!.options?.rootMargin).toBe('0px 0px 1000px 0px')
  })

  it('keeps the feed on screen while an appended page is still loading its parts', async () => {
    function StillLoading(): ReactNode {
      return use(new Promise<never>(() => {}))
    }
    loadMoreFeed.mockResolvedValue({ ok: true, data: { items: <StillLoading />, after: 't3_b' } })
    render(
      <Suspense fallback={<p>feed replaced</p>}>
        <ul>
          <li>first page</li>
        </ul>
        <Feed />
      </Suspense>,
    )

    await scrollToEnd()
    expect(screen.queryByText('feed replaced')).toBeNull()
    expect(screen.getByText('first page')).toBeTruthy()
  })

  it('ignores an intersection that has left the range', async () => {
    render(<Feed />)
    await act(async () =>
      observers[0]!.callback(
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    )
    expect(loadMoreFeed).not.toHaveBeenCalled()
  })

  it('says when the feed ends', async () => {
    loadMoreFeed.mockResolvedValue({ ok: true, data: { items: <li>last</li>, after: null } })
    render(<Feed />)
    await scrollToEnd()
    expect(screen.getByText("You've reached the end.")).toBeTruthy()
  })

  it('shows a loading note while a page is on its way', async () => {
    loadMoreFeed.mockReturnValue(new Promise(() => {}))
    render(<Feed />)
    await scrollToEnd()
    expect(screen.getByRole('status').textContent).toBe('Loading more…')
  })

  it('offers a retry when a page fails, and tries the same cursor again', async () => {
    loadMoreFeed.mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'x' } })
    loadMoreFeed.mockResolvedValueOnce({ ok: true, data: { items: <li>back</li>, after: null } })
    render(<Feed />)
    await scrollToEnd()
    expect(screen.getByRole('alert').textContent).toContain("Couldn't load more.")

    await act(async () => screen.getByRole('button', { name: 'Try again' }).click())
    await scrollToEnd()
    expect(loadMoreFeed).toHaveBeenCalledTimes(2)
    expect(loadMoreFeed).toHaveBeenLastCalledWith({ ...request, after: 't3_a', count: 25 })
    expect(screen.getByText('back')).toBeTruthy()
  })

  it('offers a retry when the connection drops, instead of loading forever', async () => {
    loadMoreFeed.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<Feed />)
    await scrollToEnd()
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain("Couldn't load more.")
  })

  it(`hands off to a real next page after ${MAX_PAGES} pages`, async () => {
    let page = 0
    loadMoreFeed.mockImplementation(async () => {
      page += 1
      return { ok: true, data: { items: <li>page {page}</li>, after: `t3_p${page}` } }
    })
    render(<Feed />)
    for (let index = 0; index < MAX_PAGES; index += 1) await scrollToEnd()
    expect(loadMoreFeed).toHaveBeenCalledTimes(MAX_PAGES)
    expect(observers.every((observer) => observer.disconnected)).toBe(true)

    const next = screen.getByRole('link', { name: 'Next page →' })
    expect(next.getAttribute('href')).toBe(`/r/pics?after=t3_p${MAX_PAGES}&count=200`)
    expect(screen.queryByRole('status')).toBeNull()

    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    fireEvent.click(next)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
  })

  it.each([
    [{ type: 'saved', filter: 'all' }, 'OL', false],
    [{ type: 'search', q: 'cats', tab: 'posts' }, 'OL', false],
    [{ type: 'search', q: 'cats', tab: 'people' }, 'UL', false],
    [{ type: 'subreddit', name: 'pics' }, 'OL', true],
  ] as const)('appends %o pages in a matching list', async (source, tag, posts) => {
    loadMoreFeed.mockResolvedValue({ ok: true, data: { items: <li>more</li>, after: null } })
    render(<InfiniteFeed base="/x" defaultSort="new" request={{ ...request, source }} />)
    await scrollToEnd()
    const list = screen.getByText('more').parentElement!
    expect(list.tagName).toBe(tag)
    expect(list.className.includes('posts')).toBe(posts)
  })

  it('keeps other URL state in the next-page link', async () => {
    let page = 0
    loadMoreFeed.mockImplementation(async () => {
      page += 1
      return { ok: true, data: { items: <li>page {page}</li>, after: `t3_p${page}` } }
    })
    render(
      <InfiniteFeed
        base="/search"
        defaultSort="new"
        extra={{ q: 'cats', tab: 'posts' }}
        request={{ ...request, source: { type: 'search', q: 'cats', tab: 'posts' }, sort: 'new' }}
      />,
    )
    for (let index = 0; index < MAX_PAGES; index += 1) await scrollToEnd()
    expect(screen.getByRole('link', { name: 'Next page →' }).getAttribute('href')).toBe(
      `/search?q=cats&tab=posts&after=t3_p${MAX_PAGES}&count=200`,
    )
  })
})
