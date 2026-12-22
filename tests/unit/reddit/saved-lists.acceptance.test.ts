import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { PullRequest } from '@/app/actions/pull'
import { fakeCookieJar } from '@/tests/helpers/cookie-jar'
import { fakeReddit } from '@/tests/helpers/reddit-api'

/** Who the request is signed in as, and the address it asks for. */
const session = { username: 'alice', token: 'token-alice', path: '/subreddits' }
const jar = { current: fakeCookieJar() }
const later: (() => Promise<void>)[] = []
const after = vi.fn((task: () => Promise<void>) => {
  later.push(task)
})

vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: session.token, username: session.username })),
  getUsername: vi.fn(async () => session.username),
  SessionUnavailableError: class extends Error {},
}))
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => jar.current),
  headers: vi.fn(async () => new Headers({ 'x-rv-path': session.path })),
}))
vi.mock('next/cache', () => ({ cacheLife: vi.fn(), refresh: vi.fn() }))
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  after,
}))
vi.mock('@/lib/auth/ended', () => ({ rememberPath: vi.fn(async () => session.path) }))

const { getMyMultis, getMySubscriptions } = await import('@/lib/reddit/reads')
const { setSubscription } = await import('@/lib/reddit/writes')
const { createMulti } = await import('@/lib/reddit/multis')
const { loadPulled } = await import('@/app/actions/pull')
const { LIST_FRESH_MS, LIST_STALE_MS } = await import('@/lib/reddit/reader-cache')
const { clearProcessMaps } = await import('@/lib/reddit/process-map')
const { resetRateLimit } = await import('@/lib/reddit/rate-limit')

const LIST = '/subreddits/mine/subscriber'
const MULTIS = '/api/multi/mine'

const multi = (name: string) => ({
  kind: 'LabeledMulti',
  data: {
    name,
    display_name: name,
    owner: 'alice',
    path: `/user/alice/m/${name}`,
    visibility: 'private',
    can_edit: true,
    created_utc: 1,
    subreddits: [],
  },
})

/** A Reddit whose joined list and custom feeds are whatever these hold at the time. */
function reddit() {
  const has = { joined: ['pics'], feeds: ['news'] }
  const paths = fakeReddit({
    joined: () => has.joined,
    reply: (path) => {
      if (path === MULTIS) return Response.json(has.feeds.map(multi))
      if (path.startsWith('/api/multi/user/')) return Response.json(multi(path.split('/').at(-1)!))
      return undefined
    },
  })
  return { has, paths }
}

const joined = async () => (await getMySubscriptions()).map((entry) => entry.name)
const feeds = async () => (await getMyMultis()).map((entry) => entry.displayName)
const count = (paths: string[], path: string) => paths.filter((entry) => entry === path).length
const advance = (ms: number) => vi.setSystemTime(Date.now() + ms)
const runLater = async () => {
  for (const task of later.splice(0)) await task()
}
// A plain string, so the request is built the same however the union is typed.
const pull = (type: string) => loadPulled({ type } as PullRequest)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  session.path = '/subreddits'
  later.length = 0
  after.mockClear()
  resetRateLimit()
  clearProcessMaps('reader-cache')
  clearProcessMaps('recent-subscriptions')
})
afterEach(() => {
  vi.useRealTimers()
})

describe('saved lists on their own pages', () => {
  it('answers a second visit to Communities from the saved copy', async () => {
    const { paths } = reddit()
    await joined()
    await feeds()
    advance(LIST_FRESH_MS - 1)
    await joined()
    await feeds()
    expect(count(paths, LIST)).toBe(1)
    expect(count(paths, MULTIS)).toBe(1)
  })

  it('answers a second visit to Custom feeds from the saved copy', async () => {
    session.path = '/multis'
    const { paths } = reddit()
    await feeds()
    advance(LIST_FRESH_MS - 1)
    await feeds()
    expect(count(paths, MULTIS)).toBe(1)
  })

  it.each([LIST_FRESH_MS, LIST_STALE_MS - 1])(
    'shows Communities a copy %i ms old at once, then reads it again',
    async (age) => {
      const { has, paths } = reddit()
      await joined()
      await feeds()
      has.joined = ['movies']
      has.feeds = ['films']
      advance(age)
      expect(await joined()).toEqual(['pics'])
      expect(await feeds()).toEqual(['news'])
      expect(paths).toHaveLength(2)
      await runLater()
      expect(count(paths, LIST)).toBe(2)
      expect(count(paths, MULTIS)).toBe(2)
      expect(await joined()).toEqual(['movies'])
      expect(await feeds()).toEqual(['films'])
    },
  )

  it.each([LIST_FRESH_MS, LIST_STALE_MS - 1])(
    'shows Custom feeds a copy %i ms old at once, then reads it again',
    async (age) => {
      session.path = '/multis'
      const { has, paths } = reddit()
      await feeds()
      has.feeds = ['films']
      advance(age)
      expect(await feeds()).toEqual(['news'])
      expect(paths).toHaveLength(1)
      await runLater()
      expect(count(paths, MULTIS)).toBe(2)
      expect(await feeds()).toEqual(['films'])
    },
  )

  it('reads Communities again after a join or a leave', async () => {
    const { has, paths } = reddit()
    await joined()
    has.joined = ['movies', 'pics']
    await setSubscription('movies', true)
    expect(await joined()).toEqual(['movies', 'pics'])
    expect(count(paths, LIST)).toBe(2)
    has.joined = ['movies']
    await setSubscription('pics', false)
    expect(await joined()).toEqual(['movies'])
    expect(count(paths, LIST)).toBe(3)
  })

  it('reads Custom feeds again after a custom feed change', async () => {
    session.path = '/multis'
    const { has, paths } = reddit()
    await feeds()
    has.feeds = ['films', 'news']
    await createMulti({ displayName: 'films', description: '' })
    expect(await feeds()).toEqual(['films', 'news'])
    expect(count(paths, MULTIS)).toBe(2)
  })
})

describe('pull to refresh', () => {
  it('asks Reddit for Communities though a fresh copy is saved', async () => {
    const { paths } = reddit()
    await joined()
    await feeds()
    expect(await pull('subreddits')).toMatchObject({ ok: true })
    expect(count(paths, LIST)).toBe(2)
  })

  it('asks Reddit for Custom feeds though a fresh copy is saved', async () => {
    session.path = '/multis'
    const { paths } = reddit()
    await feeds()
    expect(await pull('multis')).toMatchObject({ ok: true })
    expect(count(paths, MULTIS)).toBe(2)
  })
})
