// @vitest-environment happy-dom
import type * as Navigation from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { MultiView } from '@/lib/view-models'
import { renderServer } from '@/tests/helpers/render-server'
import { multiView } from '@/tests/helpers/views'

const world = { multis: [] as MultiView[] | Error }

vi.mock('@/lib/reddit/reads', () => ({
  getFeed: vi.fn(async () => ({ items: [], after: null, before: null })),
  getMyMultis: vi.fn(async () => {
    if (world.multis instanceof Error) throw world.multis
    return world.multis
  }),
}))
const warn = vi.fn()
vi.mock('@/lib/logger', () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn, error: vi.fn() } }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_000_000_000) }))
vi.mock('@/lib/auth/session', () => ({
  getUsername: vi.fn(async () => 'spez'),
  SessionUnavailableError: class extends Error {},
}))
vi.mock('@/app/actions/settings', () => ({ setFeedView: vi.fn() }))
vi.mock('@/app/actions/feed', () => ({ loadMoreFeed: vi.fn() }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ replace: vi.fn() }),
}))

const { default: OwnMultiPage } = await import('@/app/(app)/m/[multi]/page')
const { default: UserMultiPage } = await import('@/app/(app)/user/[username]/m/[multi]/page')

const own = () =>
  renderServer(
    <OwnMultiPage params={Promise.resolve({ multi: 'news' })} searchParams={Promise.resolve({})} />,
  )
const theirs = () =>
  renderServer(
    <UserMultiPage
      params={Promise.resolve({ username: 'alice', multi: 'tech' })}
      searchParams={Promise.resolve({})}
    />,
  )

beforeEach(() => {
  world.multis = []
  warn.mockClear()
})

describe('A custom feed page header', () => {
  it('shows the feed name, owner and size, with Edit, on your own feed', async () => {
    world.multis = [multiView({ displayName: 'World news', owner: 'spez' })]
    const out = await own()
    expect(out).toMatch(/<h1[^>]*>World news<\/h1>/)
    expect(out).toContain('Created by')
    expect(out).toContain('href="/user/spez"')
    expect(out).toContain('2 communities')
    expect(out).toMatch(/<a [^>]*href="\/multis\/news"[^>]*>Edit<\/a>/)
  })

  it("offers no Edit on a feed that can't be edited", async () => {
    world.multis = [
      multiView({
        name: 'tech',
        displayName: 'Tech',
        owner: 'alice',
        href: '/user/alice/m/tech',
        canEdit: false,
      }),
    ]
    const out = await theirs()
    expect(out).toMatch(/<h1[^>]*>Tech<\/h1>/)
    expect(out).not.toContain('Edit')
  })

  it('names a feed that is not in your list from its address, with no Edit', async () => {
    const out = await theirs()
    expect(out).toMatch(/<h1[^>]*>m\/tech<\/h1>/)
    expect(out).toContain('by u/')
    expect(out).not.toContain('Edit')
  })

  it('still draws the feed when your list of feeds fails to load', async () => {
    world.multis = new Error('down')
    const out = await own()
    expect(out).toMatch(/<h1[^>]*>m\/news<\/h1>/)
    expect(out).toContain('aria-label="Sort by: Hot"')
  })

  it('logs one warning for a failed custom feeds read, and names the feed from its address', async () => {
    world.multis = new Error('down')
    const out = await own()
    expect(out).toMatch(/<h1[^>]*>m\/news<\/h1>/)
    expect(warn).toHaveBeenCalledExactlyOnceWith('[reddit:multi-header] read failed', {
      error: 'Error',
    })
  })
})
