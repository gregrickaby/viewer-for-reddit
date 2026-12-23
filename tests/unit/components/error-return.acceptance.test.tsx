// @vitest-environment happy-dom
import type * as Navigation from 'next/navigation'
import { Activity, type ReactNode } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = { refresh: vi.fn(), push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }
const route = { path: '/saved' }
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => route.path,
  useRouter: () => router,
}))
vi.mock('@datadog/browser-rum-nextjs', () => ({ addNextjsError: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }))

const { readFailure } = await import('@/components/feed/read-failure')
const { FeedError } = await import('@/components/islands/feed-error')
const { RedditForbiddenError, RedditRateLimitError } = await import('@/lib/reddit/errors')

beforeEach(() => {
  router.refresh.mockClear()
  // React reports the error a boundary catches.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(cleanup)

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)))

/** A section whose read threw, so the boundary drew it. */
function broken() {
  const error = new Error('Reddit is down')
  function Broken(): never {
    throw error
  }
  return (
    <FeedError title="Couldn't load your saved items">
      <Broken />
    </FeedError>
  )
}

// Each case has its own path: what the browser keeps lives as long as the module does.
const sections: [string, string, () => ReactNode, string][] = [
  [
    'a rate limit whose wait is over',
    '/a',
    () => readFailure(new RedditRateLimitError(0)),
    'Reddit is asking us to slow down',
  ],
  [
    'a refusal',
    '/b',
    () => readFailure(new RedditForbiddenError('unknown')),
    "Reddit won't show this",
  ],
  ['a failed read', '/c', broken, "Couldn't load your saved items"],
]

describe('coming back to a section that showed a Reddit error', () => {
  it.each(sections)(
    'asks for the page again once per visit after %s, when the page was dropped',
    async (_name, path, section, title) => {
      route.path = `${path}-dropped`
      const ui = section()
      const view = render(ui)
      await settle()
      expect(screen.getByText(title)).toBeTruthy()
      expect(router.refresh).not.toHaveBeenCalled()
      view.unmount()

      const again = render(ui)
      await settle()
      expect(router.refresh).toHaveBeenCalledTimes(1)
      again.rerender(ui)
      await settle()
      expect(router.refresh).toHaveBeenCalledTimes(1)
      again.unmount()

      render(ui)
      await settle()
      expect(router.refresh).toHaveBeenCalledTimes(2)
    },
  )

  it.each(sections)(
    'asks for the page again once per visit after %s, when the page was hidden',
    async (_name, path, section) => {
      route.path = `${path}-hidden`
      const ui = section()
      const tree = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{ui}</Activity>
      const view = render(tree('visible'))
      await settle()
      expect(router.refresh).not.toHaveBeenCalled()

      view.rerender(tree('hidden'))
      await settle()
      expect(router.refresh).not.toHaveBeenCalled()
      view.rerender(tree('visible'))
      await settle()
      expect(router.refresh).toHaveBeenCalledTimes(1)
      view.rerender(tree('visible'))
      await settle()
      expect(router.refresh).toHaveBeenCalledTimes(1)
    },
  )
})

describe('a section without an error', () => {
  it('never asks for the page again', async () => {
    route.path = '/fine'
    const ui = (
      <FeedError title="Couldn't load your saved items">
        <p>posts</p>
      </FeedError>
    )
    const tree = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{ui}</Activity>
    const view = render(tree('visible'))
    view.rerender(tree('hidden'))
    view.rerender(tree('visible'))
    view.unmount()
    render(ui)
    await settle()
    expect(router.refresh).not.toHaveBeenCalled()
  })
})
