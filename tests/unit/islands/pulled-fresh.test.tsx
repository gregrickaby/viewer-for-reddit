// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { pullRead } from '@/lib/browser/pull-refresh'
import type { MoreFeedRequest } from '@/lib/feed/feed-more'

const loadMoreFeed = vi.fn()
const loadPulled = vi.fn()
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed }))
vi.mock('@/app/actions/pull', () => ({ loadPulled }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }))

const { InfiniteFeed } = await import('@/components/islands/infinite-feed')
const { Pulled } = await import('@/components/islands/pulled')

let observers: Array<{ callback: IntersectionObserverCallback; done: boolean }> = []
class FakeObserver {
  observer: (typeof observers)[number]
  constructor(callback: IntersectionObserverCallback) {
    this.observer = { callback, done: false }
    observers.push(this.observer)
  }
  observe() {}
  disconnect() {
    this.observer.done = true
  }
}

const request: MoreFeedRequest = {
  source: { type: 'home' },
  sort: 'best',
  t: 'week',
  after: 't3_a',
  count: 25,
  showSubreddit: true,
}

function feed(after: string) {
  return <InfiniteFeed base="/home" defaultSort="best" request={{ ...request, after }} />
}

function Feed() {
  return <Pulled request={{ type: 'active' }}>{feed('t3_a')}</Pulled>
}

/** A pull that reads a first page ending at `after`. */
async function pull(after: string) {
  loadPulled.mockResolvedValue({ ok: true, data: feed(after) })
  const read = await pullRead(false)!()
  await act(async () => read.apply())
}

async function scrollToEnd() {
  const live = observers.filter((observer) => !observer.done).at(-1)!
  await act(async () =>
    live.callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  )
}

function page(text: string, after: string) {
  return { ok: true, data: { items: <li>{text}</li>, after } }
}

beforeEach(() => {
  observers = []
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  loadMoreFeed.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a feed after a pull to refresh', () => {
  it('drops the pages appended to the old first page and continues from the new one', async () => {
    loadMoreFeed.mockResolvedValue(page('old second page', 't3_b'))
    render(<Feed />)
    await scrollToEnd()
    await pull('t3_new')
    expect(screen.queryByText('old second page')).toBeNull()
    await scrollToEnd()
    expect(loadMoreFeed).toHaveBeenLastCalledWith({ ...request, after: 't3_new', count: 25 })
  })

  it('ignores a page that was still on its way', async () => {
    let finish!: (value: unknown) => void
    loadMoreFeed.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    render(<Feed />)
    await scrollToEnd()
    await pull('t3_new')
    await act(async () => finish(page('old second page', 't3_b')))
    expect(screen.queryByText('old second page')).toBeNull()
  })
})
