// @vitest-environment happy-dom
import type * as Navigation from 'next/navigation'
import { Activity, StrictMode, type ReactNode } from 'react'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const router = { refresh: vi.fn() }
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => router,
}))
vi.mock('@datadog/browser-rum-nextjs', () => ({ addNextjsError: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }))

const { FeedError } = await import('@/components/islands/feed-error')
const { ReloadOnReturn } = await import('@/components/islands/reload-on-return')
const { useReloadOnReturn } = await import('@/components/islands/hooks/use-reload-on-return')
const { readFailure } = await import('@/components/feed/read-failure')
const { RedditForbiddenError } = await import('@/lib/reddit/errors')

beforeEach(() => router.refresh.mockClear())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)))

describe('coming back to a refused community', () => {
  it('asks again about a quarantined community, which the reader can opt in to', async () => {
    const ui = readFailure(new RedditForbiddenError('quarantined'), 'pics')
    const first = render(ui)
    await settle()
    first.unmount()
    render(ui)
    await settle()
    expect(router.refresh).toHaveBeenCalledTimes(1)
  })

  it.each(['private', 'banned', 'gold_only'] as const)(
    'keeps the pages when Reddit answered %s',
    async (reason) => {
      const ui = readFailure(new RedditForbiddenError(reason), 'pics')
      const first = render(ui)
      await settle()
      first.unmount()
      render(ui)
      await settle()
      expect(router.refresh).not.toHaveBeenCalled()
    },
  )
})

describe('coming back to a failed section', () => {
  it('waits for a rate limit to end before asking for the page again', async () => {
    let time = 10_000
    vi.spyOn(Date, 'now').mockImplementation(() => time)
    const panel = <p>Slow down</p>
    const ui = <ReloadOnReturn endsAt={20_000}>{panel}</ReloadOnReturn>

    const first = render(ui)
    await settle()
    expect(router.refresh).not.toHaveBeenCalled()
    first.unmount()

    time = 15_000
    const second = render(ui)
    await settle()
    expect(router.refresh).not.toHaveBeenCalled()
    second.unmount()

    time = 20_000
    render(ui)
    await settle()
    expect(router.refresh).toHaveBeenCalledTimes(1)
  })

  it('asks for the page once when two failed sections come back together', async () => {
    const errors = [new Error('first'), new Error('second')]
    const resets = [vi.fn(), vi.fn()]
    function Failed({ index }: { index: number }) {
      useReloadOnReturn(errors[index]!, { reset: resets[index]! })
      return <p>Section {index + 1} failed</p>
    }
    const ui = (
      <div>
        <Failed index={0} />
        <Failed index={1} />
      </div>
    )

    const first = render(ui)
    await settle()
    expect(router.refresh).not.toHaveBeenCalled()
    first.unmount()

    render(ui)
    await settle()
    expect(router.refresh).toHaveBeenCalledTimes(1)
    expect(resets[0]).toHaveBeenCalledTimes(1)
    expect(resets[1]).toHaveBeenCalledTimes(1)
  })

  it('does not ask for the page on a first showing under StrictMode', async () => {
    const error = new Error('first showing')
    function Failed() {
      useReloadOnReturn(error)
      return <p>Failed</p>
    }

    const view = render(
      <StrictMode>
        <Failed />
      </StrictMode>,
    )
    await settle()
    expect(router.refresh).not.toHaveBeenCalled()
    view.unmount()

    render(<Failed />)
    await settle()
    expect(router.refresh).toHaveBeenCalledTimes(1)
  })

  it('shows a FeedError section again after a return visit once it no longer throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('Reddit is down')
    let failing = true
    function Flaky(): ReactNode {
      if (failing) throw error
      return <p>posts</p>
    }
    const ui = (
      <FeedError title="Couldn't load your home feed">
        <Flaky />
      </FeedError>
    )
    const tree = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{ui}</Activity>

    const view = render(tree('visible'))
    expect(screen.getByRole('alert')).toBeTruthy()
    await settle()
    view.rerender(tree('hidden'))
    failing = false
    view.rerender(tree('visible'))
    await settle()
    expect(router.refresh).toHaveBeenCalledTimes(1)
    expect(screen.getByText('posts')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
