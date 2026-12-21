import type * as Navigation from 'next/navigation'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

const world = { error: null as unknown }

vi.mock('@datadog/browser-rum-nextjs', () => ({ addNextjsError: vi.fn() }))
vi.mock('@/lib/reddit/reads', () => ({
  getMySubscriptions: vi.fn(async () => {
    throw world.error
  }),
  getMyMultis: vi.fn(async () => []),
}))
vi.mock('@/lib/reddit/active', () => ({
  getActiveThreads: vi.fn(async () => {
    throw world.error
  }),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/app/actions/subscriptions', () => ({ setSubscription: vi.fn() }))
vi.mock('@/app/actions/multis', () => ({ setMembership: vi.fn() }))
vi.mock('@/app/actions/things', () => ({
  vote: vi.fn(),
  setSaved: vi.fn(),
  setHidden: vi.fn(),
  setFollowed: vi.fn(),
  report: vi.fn(),
  copyMarkdown: vi.fn(),
}))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => '/',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}))

const { default: NotFound } = await import('@/app/(app)/not-found')
const { default: AppError } = await import('@/app/(app)/error')
const { default: GlobalError } = await import('@/app/global-error')
const { default: SubscriptionsPage } = await import('@/app/(app)/subreddits/page')
const { ActiveSection } = await import('@/components/feed/active-section')
const { RedditRateLimitError } = await import('@/lib/reddit/errors')

afterEach(() => {
  cleanup()
  world.error = null
  document.body.innerHTML = ''
})

describe('Not found, signed in', () => {
  it('says nothing is there and leads back to Home', () => {
    render(<NotFound />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Nothing here')
    expect(screen.getByRole('link', { name: 'Back to Home' }).getAttribute('href')).toBe('/home')
  })
})

describe('Page error', () => {
  it('has a heading a screen reader can find, an alert, and a working retry', async () => {
    const retry = vi.fn()
    render(<AppError error={new Error('x')} retry={retry} />)
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Something went wrong')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })))
    expect(retry).toHaveBeenCalledOnce()
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/home')
  })
})

describe('Global error', () => {
  it('renders its own html and body, with no class names or app providers to depend on', async () => {
    const out = await renderServer(<GlobalError error={new Error('x')} retry={vi.fn()} />)
    expect(out).toMatch(/^<!DOCTYPE html><html [^>]*lang="en"/)
    expect(out).toContain('<body')
    expect(out).not.toMatch(/\sclass="/)
    expect(out).not.toMatch(/<link [^>]*stylesheet/)
  })

  it('has a heading, an alert and a retry button', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const retry = vi.fn()
    render(<GlobalError error={new Error('x')} retry={retry} />)
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Something went wrong')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })))
    expect(retry).toHaveBeenCalledOnce()
  })
})

describe('Rate limited', () => {
  const waitIsKnown = /42 seconds/
  const retryControl = () =>
    [...document.querySelectorAll('a, button')].find((item) =>
      /^Try again$/.test(item.textContent?.trim() ?? ''),
    )

  async function show(node: React.ReactNode) {
    document.body.innerHTML = await renderServer(node).catch(() => '')
    return document.body
  }

  it('tells the person how long to wait when a page cannot load its list', async () => {
    world.error = new RedditRateLimitError(42)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const body = await show(
      <SubscriptionsPage params={Promise.resolve({})} searchParams={Promise.resolve({})} />,
    )
    expect(body.textContent).toMatch(waitIsKnown)
    expect(retryControl()).toBeDefined()
  })

  it('tells the person how long to wait when a feed section cannot load', async () => {
    world.error = new RedditRateLimitError(42)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const body = await show(<ActiveSection />)
    expect(body.textContent).toMatch(waitIsKnown)
    expect(retryControl()).toBeDefined()
  })

  it('keeps the generic message when the wait is not known', () => {
    render(<AppError error={new Error('x')} retry={vi.fn()} />)
    expect(screen.getByRole('alert').textContent).not.toMatch(/\d+\s*(s\b|seconds)/)
  })
})
