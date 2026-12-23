// @vitest-environment happy-dom
import type * as Cache from 'next/cache'
import type * as Navigation from 'next/navigation'
import { Activity, type ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeCookieJar } from '@/tests/helpers/cookie-jar'
import { sample } from '@/tests/helpers/fixtures'
import { fakeReddit, listing } from '@/tests/helpers/reddit-api'

vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'alice' })),
  getUsername: vi.fn(async () => 'alice'),
  SessionUnavailableError: class extends Error {},
}))
vi.mock('@/lib/auth/ended', () => ({ rememberPath: vi.fn(async () => '/saved') }))
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => fakeCookieJar()),
  headers: vi.fn(async () => new Headers()),
}))
vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof Cache>()),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  refresh: vi.fn(),
}))
const router = { refresh: vi.fn(), push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  usePathname: () => '/saved',
  useRouter: () => router,
}))

const { SavedSection } = await import('@/components/feed/saved-list')
const { Save } = await import('@/components/islands/save')
const { clearProcessMaps } = await import('@/lib/reddit/process-map')
const { resetRateLimit } = await import('@/lib/reddit/rate-limit')

beforeEach(() => {
  resetRateLimit()
  clearProcessMaps('reader-cache')
  router.refresh.mockClear()
})
afterEach(cleanup)

const post = (id: string, title: string) => ({
  ...sample('Link'),
  id,
  name: `t3_${id}`,
  title,
  permalink: `/r/pics/comments/${id}/x/`,
  saved: true,
})

/** A Reddit whose saved list can change, and a count of the reads of it. */
function reddit(first: ReturnType<typeof post>[]) {
  const world = { saved: first }
  const paths = fakeReddit({
    reply: (path) =>
      path === '/user/alice/saved' ? Response.json(listing('t3', world.saved)) : undefined,
  })
  const reads = () => paths.filter((path) => path === '/user/alice/saved').length
  return { world, reads }
}

const serverRender = () => SavedSection({ searchParams: Promise.resolve({}) })

const wait = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 200)))

/** Arrives on the Saved list. `router.refresh()` gets a new server render, as it would. */
async function arrive(page: ReactNode) {
  const view = render(page)
  await wait()
  if (!router.refresh.mock.calls.length) return { view, page }
  router.refresh.mockClear()
  const fresh = await serverRender()
  view.rerender(fresh)
  await wait()
  return { view, page: fresh }
}

async function saveElsewhere(id: string, saved: boolean) {
  render(<Save fullname={`t3_${id}`} saved={saved} />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button'))
  })
  await wait()
  cleanup()
}

const shows = (title: string) => screen.queryByText(title) !== null

describe('coming back to the Saved list', () => {
  it('reads it once after a save elsewhere, and shows the new list', async () => {
    const { world, reads } = reddit([post('olda', 'Old fern')])
    const old = await serverRender()
    await arrive(old)
    cleanup()

    world.saved = [post('newa', 'New moss'), ...world.saved]
    await saveElsewhere('newa', false)
    const before = reads()
    const arrived = await arrive(old)
    await vi.waitFor(() => expect(shows('New moss')).toBe(true), { timeout: 2000 })
    expect(reads() - before).toBe(1)
    cleanup()

    await arrive(arrived.page)
    expect(shows('New moss')).toBe(true)
    expect(reads() - before).toBe(1)
  })

  it('reads it once after an unsave elsewhere, and drops the item', async () => {
    const { world, reads } = reddit([post('oldb', 'Kept oak'), post('newb', 'Dropped elm')])
    const old = await serverRender()
    await arrive(old)
    cleanup()

    world.saved = [post('oldb', 'Kept oak')]
    await saveElsewhere('newb', true)
    const before = reads()
    const arrived = await arrive(old)
    await vi.waitFor(() => expect(shows('Dropped elm')).toBe(false), { timeout: 2000 })
    expect(shows('Kept oak')).toBe(true)
    expect(reads() - before).toBe(1)
    cleanup()

    await arrive(arrived.page)
    expect(shows('Dropped elm')).toBe(false)
    expect(reads() - before).toBe(1)
  })

  it('reads it once when the page was only hidden, not dropped', async () => {
    const { world, reads } = reddit([post('oldc', 'Old ivy')])
    const old = await serverRender()
    const tree = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{old}</Activity>
    const view = render(tree('visible'))
    await wait()
    view.rerender(tree('hidden'))

    world.saved = [post('newc', 'New sage'), ...world.saved]
    const other = render(<Save fullname="t3_newc" saved={false} />)
    await act(async () => {
      fireEvent.click(other.getByRole('button', { name: 'Save' }))
    })
    await wait()
    other.unmount()
    const before = reads()
    view.rerender(tree('visible'))
    await wait()
    if (router.refresh.mock.calls.length) {
      view.rerender(<Activity mode="visible">{await serverRender()}</Activity>)
    }
    await vi.waitFor(() => expect(shows('New sage')).toBe(true), { timeout: 2000 })
    expect(reads() - before).toBe(1)
  })

  it('reads nothing when nothing changed', async () => {
    const { reads } = reddit([post('oldd', 'Still yew')])
    const old = await serverRender()
    const arrived = await arrive(old)
    cleanup()
    const before = reads()

    await arrive(arrived.page)
    expect(shows('Still yew')).toBe(true)
    expect(reads()).toBe(before)
  })
})
