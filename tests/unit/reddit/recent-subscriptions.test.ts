import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { sample } from '@/tests/helpers/fixtures'

const redditFetch = vi.fn()
let accessToken = 'tok'
let reader = 0
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken, username: 'fixture_user' })),
}))
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))

const { getMySubscriptions } = await import('@/lib/reddit/reads')
const { setSubscription } = await import('@/lib/reddit/writes')
const {
  carrySubscriptions,
  dropSubscription,
  MAX_READERS,
  RECENT_MS,
  recordSubscription,
  withRecentSubscriptions,
} = await import('@/lib/reddit/recent-subscriptions')

const community = (name: string) => ({
  ...sample('Subreddit'),
  id: name.toLowerCase(),
  display_name: name,
  subreddit_type: 'public',
})

/** Reddit takes the write, and its list of subscriptions still says what it said before. */
function redditListing(...names: string[]) {
  redditFetch.mockImplementation(async (path: string) =>
    path === '/api/subscribe'
      ? {}
      : {
          kind: 'Listing',
          data: {
            after: null,
            before: null,
            children: names.map((name) => ({ kind: 't5', data: community(name) })),
          },
        },
  )
}

const listed = async () => (await getMySubscriptions()).map(({ kind, name }) => `${kind}:${name}`)

beforeEach(() => {
  reader += 1
  accessToken = `tok-${reader}`
  redditFetch.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('subscriptions Reddit has not listed yet', () => {
  it('lists a community just joined, in its A to Z place, with no extra Reddit call', async () => {
    redditListing('aww', 'pics')
    await setSubscription('movies', true)
    expect(await listed()).toEqual(['community:aww', 'community:movies', 'community:pics'])
    expect(redditFetch).toHaveBeenCalledTimes(2)
    expect((await getMySubscriptions())[1]).toMatchObject({ href: '/r/movies', subscribed: true })
  })

  it('leaves out a community just left, whatever the case of its name', async () => {
    redditListing('AskReddit', 'pics')
    await setSubscription('askreddit', false)
    expect(await listed()).toEqual(['community:pics'])
  })

  it('lists a person just followed', async () => {
    redditListing('pics')
    await setSubscription('u_spez', true)
    expect(await listed()).toEqual(['community:pics', 'user:spez'])
    expect((await getMySubscriptions())[1]).toMatchObject({ href: '/user/spez' })
    await setSubscription('u_spez', false)
    expect(await listed()).toEqual(['community:pics'])
  })

  it("keeps Reddit's own entry once the list has caught up", async () => {
    redditListing('pics')
    await setSubscription('pics', true)
    const all = await getMySubscriptions()
    expect(all).toHaveLength(1)
    expect(all[0]!.fullname).toBe('t5_pics')
    expect(all[0]!.title).not.toBe('')
  })

  it('changes nothing when Reddit refuses the write', async () => {
    redditFetch.mockRejectedValueOnce(new Error('refused'))
    await expect(setSubscription('movies', true)).rejects.toThrow('refused')
    redditListing('pics')
    expect(await listed()).toEqual(['community:pics'])
  })

  it("goes back to Reddit's list after a while", () => {
    vi.useFakeTimers()
    recordSubscription('tok-old', 'movies', true)
    vi.advanceTimersByTime(RECENT_MS)
    expect(withRecentSubscriptions('tok-old', [])).toEqual([])
  })

  it('keeps one reader apart from another, and forgets the oldest past the limit', () => {
    recordSubscription('first', 'movies', true)
    expect(withRecentSubscriptions('second', [])).toEqual([])
    for (let index = 0; index < MAX_READERS; index += 1) {
      recordSubscription(`reader-${index}`, 'pics', true)
    }
    expect(withRecentSubscriptions('first', [])).toEqual([])
    expect(withRecentSubscriptions('reader-0', [])).toHaveLength(1)
  })
})

describe('dropping a remembered change', () => {
  const shown = (owner: string) => withRecentSubscriptions(owner, []).map((entry) => entry.name)

  it('drops it under the old token and the refreshed one', () => {
    recordSubscription('dora\nold', 'movies', true)
    carrySubscriptions('dora\nold', 'dora\nnew')
    dropSubscription('dora\nnew', 'Movies')
    expect(shown('dora\nold')).toEqual([])
    expect(shown('dora\nnew')).toEqual([])
  })

  it('keeps another reader’s change to the same community', () => {
    recordSubscription('erin\ntok', 'movies', true)
    recordSubscription('finn\ntok', 'movies', true)
    dropSubscription('erin\ntok', 'movies')
    expect(shown('erin\ntok')).toEqual([])
    expect(shown('finn\ntok')).toEqual(['movies'])
  })
})
