// @vitest-environment happy-dom
import type * as Navigation from 'next/navigation'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Pull from '@/app/actions/pull'
import { pullRead } from '@/lib/browser/pull-refresh'
import { fakeCookieJar } from '@/tests/helpers/cookie-jar'
import { fakeReddit } from '@/tests/helpers/reddit-api'

vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'alice' })),
  getUsername: vi.fn(async () => 'alice'),
  SessionUnavailableError: class extends Error {},
}))
vi.mock('@/lib/auth/ended', () => ({ rememberPath: vi.fn(async () => '/subreddits') }))
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => fakeCookieJar()),
  headers: vi.fn(async () => new Headers()),
}))
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => '/subreddits',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}))
vi.mock('@/app/actions/pull', async (importOriginal) => {
  const actual = await importOriginal<typeof Pull>()
  return { loadPulled: vi.fn(actual.loadPulled) }
})

const { loadPulled } = await import('@/app/actions/pull')
const { SubscriptionSection } = await import('@/components/subscriptions/subscription-section')
const { MultiList } = await import('@/components/multi/multi-list')
const { clearProcessMaps } = await import('@/lib/reddit/process-map')
const { resetRateLimit } = await import('@/lib/reddit/rate-limit')

beforeEach(() => {
  resetRateLimit()
  clearProcessMaps('reader-cache')
  vi.mocked(loadPulled).mockClear()
})
afterEach(cleanup)

async function pull() {
  const read = await pullRead(false)!()
  act(() => read.apply())
  return read
}

const rows = () =>
  screen
    .queryAllByRole('listitem')
    .flatMap((row) => row.querySelector('a')?.getAttribute('href') ?? [])

/** The Communities tab filtered to "pi", on a Reddit whose joined list can change or refuse. */
async function communities() {
  const reddit = { joined: ['pics', 'aww'], refuse: false }
  fakeReddit({
    joined: () => reddit.joined,
    reply: () => (reddit.refuse ? new Response('{}', { status: 429 }) : undefined),
  })
  render(await SubscriptionSection({ searchParams: Promise.resolve({ q: 'pi' }) }))
  return reddit
}

describe('pulling the Subscriptions list', () => {
  it('asks for the tab and filter on screen', async () => {
    await communities()
    await pull()
    expect(loadPulled).toHaveBeenCalledExactlyOnceWith({
      type: 'subreddits',
      tab: 'communities',
      q: 'pi',
    })
  })

  it('keeps the filter applied and the typed text', async () => {
    const reddit = await communities()
    const box = screen.getByRole<HTMLInputElement>('searchbox')
    fireEvent.change(box, { target: { value: 'pin' } })
    reddit.joined = ['pics', 'pizza', 'aww']
    await pull()
    expect(rows()).toEqual(['/r/pics', '/r/pizza'])
    expect(screen.getByRole('searchbox')).toBe(box)
    expect(box.value).toBe('pin')
  })

  it('keeps the list when the read is refused, and says why', async () => {
    const reddit = await communities()
    reddit.refuse = true
    const read = await pull()
    expect(read.error).toEqual(expect.any(String))
    expect(rows()).toEqual(['/r/pics'])
  })
})

describe('pulling the Custom feeds list', () => {
  it('asks for the custom feeds', async () => {
    fakeReddit()
    render(await MultiList())
    await pull()
    expect(loadPulled).toHaveBeenCalledExactlyOnceWith({ type: 'multis' })
  })
})

describe('what a pull of a list draws', () => {
  const link = (name: RegExp) => screen.queryByRole('link', { name })

  it('draws the custom feeds', async () => {
    fakeReddit({
      reply: () =>
        Response.json([
          {
            kind: 'LabeledMulti',
            data: {
              name: 'ferns',
              display_name: 'Fern feed',
              owner: 'alice',
              path: '/user/alice/m/ferns',
              visibility: 'private',
              can_edit: true,
              created_utc: 1,
              subreddits: [],
            },
          },
        ]),
    })
    const result = await loadPulled({ type: 'multis' })
    render(result.ok ? result.data : null)
    expect(link(/Fern feed/)).not.toBeNull()
  })

  it('draws the Subscriptions tab and filter it was asked for', async () => {
    fakeReddit({ joined: () => ['pics', 'u_fern', 'u_moss'] })
    const result = await loadPulled({ type: 'subreddits', tab: 'people', q: 'fer' })
    render(result.ok ? result.data : null)
    expect(link(/^u\/fern/)).not.toBeNull()
    expect(link(/^u\/moss/)).toBeNull()
    expect(link(/^r\/pics/)).toBeNull()
  })
})
