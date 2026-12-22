// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import type { MoreFeedRequest } from '@/lib/feed/feed-more'

const loadMoreFeed = vi.fn()
const loadPulled = vi.fn()
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed }))
vi.mock('@/app/actions/pull', () => ({ loadPulled }))
vi.mock('next/offline', () => ({ useOffline: () => false }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/r/pics/comments/abc/title',
  useRouter: () => ({ replace: vi.fn() }),
}))

const { InfiniteFeed } = await import('@/components/islands/infinite-feed')
const { InPost, useMarkPostOpen } = await import('@/components/islands/post-open')
const { Pulled } = await import('@/components/islands/pulled')
const { PullToRefresh } = await import('@/components/islands/pull-to-refresh')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const request: MoreFeedRequest = {
  source: { type: 'home' },
  sort: 'best',
  t: 'week',
  after: 't3_b',
  count: 25,
  showSubreddit: true,
}

const rows = (ids: string[]) => ids.map((id) => <li data-fullname={id} key={id} />)

const feed = { type: 'active' } as const
const thread = { type: 'thread', id: 'abc', focus: null, search: {} } as const

function OpenPost() {
  useMarkPostOpen()
  return null
}

/** A feed with a post open over it. */
function Page() {
  return (
    <>
      <main>
        <Pulled request={feed}>
          <ol>{rows(['a', 'b'])}</ol>
          <InfiniteFeed base="/home" defaultSort="best" request={request} />
        </Pulled>
      </main>
      <InPost value>
        <div data-post-stack>
          <OpenPost />
          <Pulled request={thread}>
            <article>Post</article>
          </Pulled>
        </div>
      </InPost>
      <PullToRefresh />
    </>
  )
}

it('keeps the feed under a post as it was, so no post repeats or goes missing', async () => {
  const observers: IntersectionObserverCallback[] = []
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        observers.push(callback)
      }
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('standalone') }))
  window.history.replaceState(null, '', '/r/pics/comments/abc/title')
  loadMoreFeed.mockResolvedValue({ ok: true, data: { items: rows(['c', 'd']), after: null } })
  loadPulled.mockResolvedValue({ ok: true, data: <article>Post, read again</article> })
  render(<Page />)
  await act(async () =>
    observers[0]!(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  )
  const ids = () =>
    [...document.querySelectorAll<HTMLElement>('[data-fullname]')].map((el) => el.dataset.fullname)
  expect(ids()).toEqual(['a', 'b', 'c', 'd'])

  const target = document.querySelector('article')!
  for (const [type, y] of [
    ['touchstart', 100],
    ['touchmove', 200],
    ['touchmove', 300],
    ['touchend', 300],
  ] as const) {
    const event = new Event(type, { bubbles: true, cancelable: true })
    const touches = type === 'touchend' ? [] : [{ clientX: 100, clientY: y, target }]
    Object.defineProperty(event, 'touches', { value: touches })
    await act(async () => {
      target.dispatchEvent(event)
    })
  }
  await act(async () => new Promise((resolve) => setTimeout(resolve, 100)))

  expect(loadPulled.mock.calls).toEqual([[thread]])
  expect(document.querySelector('article')!.textContent).toBe('Post, read again')
  expect(ids()).toEqual(['a', 'b', 'c', 'd'])
})
