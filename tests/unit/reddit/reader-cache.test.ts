import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

import { fakeCookieJar } from '@/tests/helpers/cookie-jar'
import { account, community, fakeReddit, listing } from '@/tests/helpers/reddit-api'

/** Who the request is signed in as, and the address it asks for. */
const session = { username: 'alice', token: 'token-alice', path: '/home' }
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

const { getMe, getMyMultis, getMySubscriptions, getSubreddit } = await import('@/lib/reddit/reads')
const { setSubscription } = await import('@/lib/reddit/writes')
const { createMulti, deleteMulti, setMultiMembership, updateMulti } =
  await import('@/lib/reddit/multis')
const { selectUserFlair } = await import('@/lib/reddit/user-flair')
const { clearCommunityPanels, getCommunityPanel, PANEL_TTL_MS } =
  await import('@/lib/reddit/community-panel')
const { clearHoverCards, getHoverCard } = await import('@/lib/reddit/cards')
const cache = await import('@/lib/reddit/reader-cache')
const { clearProcessMaps, processMap, SWEEP_MS } = await import('@/lib/reddit/process-map')
const {
  countRequest,
  noteReader,
  readerAllowance,
  readerOf,
  recordRefusal,
  resetRateLimit,
  secondsUntilAllowed,
} = await import('@/lib/reddit/rate-limit')
const { RedditAuthError, RedditForbiddenError, RedditRateLimitError, RedditApiError } =
  await import('@/lib/reddit/errors')

const LIST = '/subreddits/mine/subscriber'

function signIn(username: string, token = `token-${username}`) {
  session.username = username
  session.token = token
}

const names = async () => (await getMySubscriptions()).map((entry) => entry.name)
const count = (paths: string[], path: string) => paths.filter((entry) => entry === path).length
const byToken = () => fakeReddit({ joined: (token) => [token.replace('token-', 'club_')] })
const advance = (ms: number) => vi.setSystemTime(Date.now() + ms)
const runLater = async () => {
  for (const task of later.splice(0)) await task()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  signIn('alice')
  session.path = '/home'
  later.length = 0
  after.mockClear()
  resetRateLimit()
  clearCommunityPanels()
  clearHoverCards()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('one reader, one copy', () => {
  it('answers a repeat read of the list, the feeds, the account and a community', async () => {
    const paths = fakeReddit()
    for (let visit = 0; visit < 2; visit += 1) {
      await getMySubscriptions()
      await getMyMultis()
      await getMe()
      await getSubreddit('Pics')
    }
    expect(paths).toHaveLength(4)
    await getSubreddit('pics')
    expect(paths).toHaveLength(4)
  })

  it('never shows one reader another reader’s, in turn', async () => {
    const paths = byToken()
    expect(await names()).toEqual(['club_alice'])
    signIn('bob')
    expect(await names()).toEqual(['club_bob'])
    signIn('alice')
    expect(await names()).toEqual(['club_alice'])
    signIn('bob')
    expect(await names()).toEqual(['club_bob'])
    expect(count(paths, LIST)).toBe(2)
  })

  it('keeps a community’s details, private ones included, to the reader who read them', async () => {
    const paths = fakeReddit({
      about: (name, token) =>
        community(name, {
          subreddit_type: 'private',
          user_is_subscriber: token === 'token-alice',
        }),
    })
    expect((await getSubreddit('secret')).subscribed).toBe(true)
    signIn('bob')
    expect((await getSubreddit('secret')).subscribed).toBe(false)
    expect(count(paths, '/r/secret/about')).toBe(2)
  })

  it('takes a name’s case as one reader, and reads again with a refreshed token', async () => {
    const paths = byToken()
    await names()
    signIn('Alice', 'token-alice')
    expect(await names()).toEqual(['club_alice'])
    expect(count(paths, LIST)).toBe(1)
    signIn('alice', 'token-refreshed')
    expect(await names()).toEqual(['club_refreshed'])
    expect(count(paths, LIST)).toBe(2)
  })

  it('keeps nothing for a session that names nobody', async () => {
    const paths = byToken()
    signIn('', 'token-x')
    await names()
    await names()
    expect(count(paths, LIST)).toBe(2)
    expect(processMap('reader-cache').size).toBe(0)
  })

  it('holds no token in a key or a value', async () => {
    fakeReddit()
    await getMySubscriptions()
    await getMe()
    await getSubreddit('pics')
    const kept = JSON.stringify([...processMap('reader-cache')])
    expect(kept).toContain('alice')
    expect(kept).not.toContain('token-alice')
  })

  it('does not keep an account Reddit names as someone else', async () => {
    const paths = fakeReddit({ me: () => account('mallory') })
    await getMe()
    await getMe()
    expect(count(paths, '/api/v1/me')).toBe(2)
  })
})

describe('nothing outstays its time', () => {
  const size = (name: string) => processMap(name).size

  beforeEach(() => {
    vi.useFakeTimers()
    // So the timer is one the fake clock runs.
    clearProcessMaps('sweep-timer')
  })

  it('drops a reader’s entries without the reader asking again', async () => {
    fakeReddit()
    await names()
    await getMyMultis()
    await getMe()
    await getSubreddit('pics')
    await setSubscription('movies', true)
    await names()
    expect(size('reader-cache')).toBeGreaterThan(0)
    expect(size('recent-subscriptions')).toBe(1)
    await vi.advanceTimersByTimeAsync(cache.LIST_STALE_MS)
    expect(size('reader-cache')).toBe(0)
    expect(size('recent-subscriptions')).toBe(0)
  })

  it('keeps a list for as long as it may be shown', async () => {
    fakeReddit()
    await names()
    await vi.advanceTimersByTimeAsync(cache.LIST_STALE_MS - 2 * SWEEP_MS)
    expect(size('reader-cache')).toBe(1)
  })

  it('drops a community’s saved rules and widgets', async () => {
    fakeReddit({ about: (name) => community(name, { subreddit_type: 'private' }) })
    await getCommunityPanel('secret')
    expect(size('panel:rules') + size('panel:widgets')).toBe(2)
    await vi.advanceTimersByTimeAsync(PANEL_TTL_MS + SWEEP_MS)
    expect(size('panel:rules') + size('panel:widgets')).toBe(0)
  })

  it('drops the budget, the token’s name and the allowance once their time is over', async () => {
    const allowance = readerAllowance('test', 1, 0)
    const reset = 600
    noteReader('token-alice', 'alice')
    recordRefusal('token-alice', reset)
    const settle = countRequest('token-alice')
    allowance.spend({ username: 'alice', accessToken: 'token-bob' })
    // Each is still counting.
    await vi.advanceTimersByTimeAsync(SWEEP_MS - 1000)
    expect(() => allowance.spend({ username: 'alice', accessToken: 'token-bob' })).toThrow()
    await vi.advanceTimersByTimeAsync(2 * SWEEP_MS)
    expect(size('allowance:test')).toBe(0)
    expect(size('budgets')).toBe(1)
    expect(secondsUntilAllowed('token-alice')).toBeGreaterThan(0)
    await vi.advanceTimersByTimeAsync(reset * 1000)
    expect(size('budgets')).toBe(0)
    expect(readerOf('token-alice')).toBe('alice')
    await vi.advanceTimersByTimeAsync(cache.LIST_STALE_MS)
    expect(size('token-readers')).toBe(0)
    // A request still out is counted until it is answered.
    expect(size('pending-requests')).toBe(1)
    settle()
    expect(size('pending-requests')).toBe(0)
  })

  /** A read of one section that answers when told to. */
  const held = () => {
    let answer: (value: string) => void = () => {}
    const read = () => new Promise<string>((resolve) => (answer = resolve))
    const done = cache.readThrough('alice\nhash', 'list', read, { freshMs: cache.LIST_FRESH_MS })
    return { done, answer: (value: string) => answer(value) }
  }
  const readAgain = () =>
    cache.readThrough('alice\nhash', 'list', async () => 'new', { freshMs: cache.LIST_FRESH_MS })

  it('holds a read to the write it followed, though the hold is swept while it runs', async () => {
    cache.forget('alice', 'list')
    await vi.advanceTimersByTimeAsync(cache.SETTLE_MS - 1)
    const early = held()
    await vi.advanceTimersByTimeAsync(SWEEP_MS)
    early.answer('old')
    await early.done
    expect(await readAgain()).toBe('new')
  })

  it('keeps the answer of a read that a sweep overtakes on an expired entry', async () => {
    await cache.readThrough('alice\nhash', 'list', async () => 'old', { freshMs: 1000 })
    await vi.advanceTimersByTimeAsync(2000)
    const late = held()
    await vi.advanceTimersByTimeAsync(SWEEP_MS)
    late.answer('kept')
    await late.done
    expect(await readAgain()).toBe('kept')
  })

  it('runs one timer however often it is asked for', async () => {
    fakeReddit()
    await names()
    await getSubreddit('pics')
    await setSubscription('movies', true)
    vi.resetModules()
    const again = await import('@/lib/reddit/reader-cache')
    await again.readThrough('r0', 'me', async () => 0, { freshMs: 1000 })
    expect(vi.getTimerCount()).toBe(1)
  })
})

describe('what one token read', () => {
  /** A private community: its details, rules and widgets follow the token that asks. */
  const own = () =>
    fakeReddit({
      joined: (token) => [token.replace('token-', 'club_')],
      about: (name, token) =>
        community(name, { subreddit_type: 'private', title: token.replace('token-', 'seen_by_') }),
      reply: (path, token) => {
        if (path === '/api/multi/mine') {
          return Response.json([
            {
              kind: 'LabeledMulti',
              data: {
                name: token.replace('token-', 'feed_'),
                display_name: token.replace('token-', 'feed_'),
                owner: 'alice',
                path: '/user/alice/m/news',
                visibility: 'private',
                can_edit: true,
                created_utc: 1,
                subreddits: [],
              },
            },
          ])
        }
        if (path === '/api/v1/me') return Response.json(account('alice'))
        if (path.endsWith('/about/rules')) {
          return Response.json({ rules: [{ short_name: token.replace('token-', 'rule_') }] })
        }
        return undefined
      },
    })

  const everything = async () =>
    JSON.stringify([
      await getMySubscriptions(),
      await getMyMultis(),
      await getSubreddit('secret'),
      await getCommunityPanel('secret'),
    ])

  it.each([
    ['one', 'other'],
    ['other', 'one'],
  ])('is all that token is answered with, %s first', async (first, second) => {
    const paths = own()
    signIn('alice', `token-${first}`)
    await everything()
    await getMe()
    signIn('alice', `token-${second}`)
    const seen = await everything()
    expect(seen).toContain(`seen_by_${second}`)
    expect(seen).toContain(`rule_${second}`)
    expect(seen).not.toContain(first === 'one' ? '_one' : '_other')
    await getMe()
    expect(count(paths, '/api/v1/me')).toBe(2)
  })

  it('takes a join into no other token’s list, and clears every token’s copy', async () => {
    const paths = own()
    signIn('alice', 'token-one')
    await names()
    signIn('alice', 'token-two')
    await setSubscription('movies', true)
    expect(await names()).toEqual(['club_two', 'movies'])
    signIn('alice', 'token-one')
    expect(await names()).toEqual(['club_one'])
    expect(count(paths, LIST)).toBe(3)
  })

  it('stays with that token when read again after the response', async () => {
    let round = 'before'
    fakeReddit({ joined: (token) => [`${token.replace('token-', '')}_${round}`] })
    signIn('alice', 'token-one')
    await names()
    round = 'after'
    advance(cache.LIST_FRESH_MS)
    await names()
    signIn('alice', 'token-two')
    await runLater()
    expect(await names()).toEqual(['two_after'])
    signIn('alice', 'token-one')
    expect(await names()).toEqual(['one_after'])
  })

  it('leaves out a refusal made to an earlier token', async () => {
    fakeReddit({
      reply: (path, token) =>
        path.endsWith('/api/widgets') && token === 'token-granted'
          ? Response.json({
              items: { w: { kind: 'textarea', shortName: 'Hello', textHtml: '<p>Hi</p>' } },
              layout: { sidebar: { order: ['w'] } },
            })
          : undefined,
    })
    expect((await getCommunityPanel('ferns'))?.widgets).toEqual([])
    signIn('alice', 'token-granted')
    expect((await getCommunityPanel('ferns'))?.widgets).toHaveLength(1)
  })
})

describe('rules and widgets read after the details were', () => {
  it('are kept to that reader, since the community may have closed since', async () => {
    let type = 'public'
    fakeReddit({
      about: (name) => community(name, { subreddit_type: type }),
      reply: (path, token) =>
        path.endsWith('/about/rules')
          ? Response.json({ rules: [{ short_name: token.replace('token-', 'rule_') }] })
          : undefined,
    })
    // Alice's details are kept from a moment when anyone could read the community.
    await getSubreddit('ferns')
    type = 'private'
    await getCommunityPanel('ferns')
    type = 'public'
    signIn('bob')
    expect(JSON.stringify(await getCommunityPanel('ferns'))).not.toContain('rule_alice')
  })
})

describe('what is never kept', () => {
  it.each([
    [401, RedditAuthError],
    [403, RedditForbiddenError],
    [429, RedditRateLimitError],
    [500, RedditApiError],
  ])('keeps no %i', async (status, type) => {
    let failing = true
    const paths = fakeReddit({
      reply: () => (failing ? new Response('{}', { status }) : undefined),
    })
    await expect(getSubreddit('pics')).rejects.toBeInstanceOf(type)
    failing = false
    resetRateLimit()
    await expect(getSubreddit('pics')).resolves.toMatchObject({ name: 'pics' })
    expect(paths).toHaveLength(2)
  })

  it('drops everything of a reader whose token Reddit refuses', async () => {
    let refused = false
    const paths = fakeReddit({
      reply: (path) =>
        refused && path === '/api/multi/mine' ? new Response('{}', { status: 401 }) : undefined,
    })
    await names()
    refused = true
    await expect(getMyMultis()).rejects.toBeInstanceOf(RedditAuthError)
    await names()
    expect(count(paths, LIST)).toBe(2)
  })
})

describe('writes', () => {
  it('reads the list and the community again after a join or a leave', async () => {
    const paths = fakeReddit()
    await names()
    await getSubreddit('movies')
    await setSubscription('movies', true)
    expect(await names()).toEqual(['movies', 'pics'])
    await getSubreddit('movies')
    expect(count(paths, LIST)).toBe(2)
    expect(count(paths, '/r/movies/about')).toBe(2)
    await setSubscription('pics', false)
    expect(await names()).toEqual(['movies'])
  })

  it('keeps what is read soon after a write only until Reddit has caught up', async () => {
    const paths = fakeReddit()
    await setSubscription('movies', true)
    await names()
    await names()
    expect(count(paths, LIST)).toBe(1)
    advance(cache.SETTLE_MS)
    await names()
    expect(count(paths, LIST)).toBe(2)
    expect(later).toHaveLength(0)
  })

  it('does not put back what a read under way brought before the write', async () => {
    let release = () => {}
    let held = true
    const paths = fakeReddit({
      reply: async (path) => {
        if (path !== LIST || !held) return undefined
        held = false
        await new Promise<void>((resolve) => {
          release = resolve
        })
        return Response.json(listing('t5', [community('old')]))
      },
    })
    const early = names()
    await vi.waitFor(() => expect(paths).toContain(LIST))
    await setSubscription('movies', true)
    release()
    await early
    expect(await names()).toEqual(['movies', 'pics'])
    expect(count(paths, LIST)).toBe(2)
  })

  it('asks on the custom feed pages while Reddit may still answer as before', async () => {
    let answer = ['old']
    const paths = fakeReddit({
      reply: (path) =>
        path === '/api/multi/mine'
          ? Response.json(
              answer.map((name) => ({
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
              })),
            )
          : undefined,
    })
    const feeds = async () => (await getMyMultis()).map((entry) => entry.name)
    await deleteMulti('old')
    // The hold is the reader's, so a refreshed token is held to it too.
    signIn('alice', 'token-refreshed')
    expect(await feeds()).toEqual(['old'])
    answer = ['new']
    session.path = '/multis'
    expect(await feeds()).toEqual(['new'])
    advance(cache.SETTLE_MS)
    await feeds()
    const asked = count(paths, '/api/multi/mine')
    await feeds()
    expect(count(paths, '/api/multi/mine')).toBe(asked)
  })

  it('asks on /subreddits after a leave that timed out, until Reddit has caught up', async () => {
    let joined = ['pics']
    const paths = fakeReddit({
      joined: () => joined,
      reply: (path) => {
        if (path === '/api/subscribe') throw new DOMException('timed out', 'TimeoutError')
        return undefined
      },
    })
    session.path = '/subreddits'
    await expect(setSubscription('pics', false)).rejects.toThrow()
    // The hold is the reader's, so a refreshed token is held to it too.
    signIn('alice', 'token-refreshed')
    expect(await names()).toEqual(['pics'])
    joined = []
    expect(await names()).toEqual([])
    expect(count(paths, LIST)).toBe(2)
    advance(cache.SETTLE_MS)
    await names()
    await names()
    expect(count(paths, LIST)).toBe(3)
  })

  it.each([
    ['leave', true],
    ['join', false],
  ])('takes Reddit’s word for a community after a %s of it timed out', async (_, first) => {
    let timedOut = false
    // The list trails: it has what it had before the first change.
    fakeReddit({
      joined: () => (first ? ['pics'] : ['movies', 'pics']),
      reply: (path) => {
        if (path === '/api/subscribe' && timedOut) {
          throw new DOMException('timed out', 'TimeoutError')
        }
        return undefined
      },
    })
    session.path = '/subreddits'
    await setSubscription('aww', true)
    await setSubscription('movies', first)
    timedOut = true
    await expect(setSubscription('Movies', !first)).rejects.toThrow()
    expect(await names()).toEqual(first ? ['aww', 'pics'] : ['aww', 'movies', 'pics'])
  })

  /** A join Reddit takes, then a leave of it answered with `answer`, on a list that trails both. */
  async function leaveAnswered(answer: () => Response) {
    let answering = false
    const paths = fakeReddit({
      reply: (path) => (path === '/api/subscribe' && answering ? answer() : undefined),
    })
    session.path = '/subreddits'
    await setSubscription('movies', true)
    answering = true
    await expect(setSubscription('movies', false)).rejects.toThrow()
    // A 429 holds this token back, which would stop the list read too.
    resetRateLimit()
    return paths
  }

  it.each([403, 429])('keeps an accepted join after a leave refused with %i', async (status) => {
    const paths = await leaveAnswered(() => new Response('{}', { status }))
    expect(await names()).toEqual(['movies', 'pics'])
    expect(await names()).toEqual(['movies', 'pics'])
    expect(count(paths, LIST)).toBe(1)
  })

  it.each([
    ['a 500', () => new Response('{}', { status: 500 })],
    ['an unreadable 200', () => new Response('<html>')],
  ])('is unsure of a leave answered with %s', async (_, answer) => {
    const paths = await leaveAnswered(answer)
    expect(await names()).toEqual(['pics'])
    await names()
    expect(count(paths, LIST)).toBe(2)
  })

  const refusing = (path: string, status: number) =>
    fakeReddit({
      reply: (asked) => (asked.startsWith(path) ? new Response('{}', { status }) : undefined),
    })
  const leave = () => setSubscription('pics', false)
  const drop = () => deleteMulti('news')

  it.each([
    ['/subreddits', '/api/subscribe', leave, getMySubscriptions, LIST],
    ['/multis', '/api/multi/user/', drop, getMyMultis, '/api/multi/mine'],
  ])('keeps the copy on %s after a write answered 429', async (page, at, write, read, list) => {
    const paths = refusing(at, 429)
    session.path = page
    const saved = await read()
    await expect(write()).rejects.toBeInstanceOf(RedditRateLimitError)
    expect(await read()).toEqual(saved)
    expect(count(paths, list)).toBe(1)
  })

  it('keeps the list when a leave is over budget before it is sent', async () => {
    const paths = fakeReddit()
    session.path = '/subreddits'
    await names()
    recordRefusal(session.token, 600)
    await expect(leave()).rejects.toBeInstanceOf(RedditRateLimitError)
    expect(await names()).toEqual(['pics'])
    expect(paths).toEqual([LIST])
  })

  it('keeps a community’s details after a flair answered 429', async () => {
    const paths = refusing('/r/pics/api/selectflair', 429)
    await getSubreddit('pics')
    await expect(selectUserFlair('pics', null)).rejects.toBeInstanceOf(RedditRateLimitError)
    await getSubreddit('pics')
    expect(count(paths, '/r/pics/about')).toBe(1)
  })

  it.each([
    ['/subreddits', '/api/subscribe', leave, getMySubscriptions, LIST],
    ['/multis', '/api/multi/user/', drop, getMyMultis, '/api/multi/mine'],
  ])('reads %s again after a write answered 403', async (page, at, write, read, list) => {
    const paths = refusing(at, 403)
    session.path = page
    await read()
    await expect(write()).rejects.toBeInstanceOf(RedditForbiddenError)
    await read()
    expect(count(paths, list)).toBe(2)
  })

  it('answers a second visit to /subreddits from the copy after a join', async () => {
    const paths = fakeReddit()
    session.path = '/subreddits'
    await setSubscription('movies', true)
    await names()
    await names()
    expect(count(paths, LIST)).toBe(1)
  })

  it.each([
    ['creating', () => createMulti({ displayName: 'News', description: '' })],
    [
      'updating',
      () => updateMulti('news', { displayName: 'News', description: '', visibility: 'private' }),
    ],
    ['deleting', () => deleteMulti('news')],
    ['changing the members of', () => setMultiMembership('news', 'pics', true)],
  ])('reads custom feeds again after %s one, even a failed one', async (_, write) => {
    const paths = fakeReddit({
      reply: (path) =>
        path.startsWith('/api/multi/user/')
          ? Response.json({
              kind: 'LabeledMulti',
              data: {
                name: 'news',
                display_name: 'News',
                owner: 'alice',
                path: '/user/alice/m/news',
                visibility: 'private',
                can_edit: true,
                created_utc: 1,
                subreddits: [],
              },
            })
          : undefined,
    })
    await getMyMultis()
    await write().catch(() => {})
    await getMyMultis()
    expect(count(paths, '/api/multi/mine')).toBe(2)
  })

  it('clears one community for one reader', async () => {
    const paths = fakeReddit()
    await getSubreddit('pics')
    await getSubreddit('aww')
    signIn('bob')
    await getSubreddit('pics')
    cache.forget('Alice', cache.communitySection('PICS'))
    await getSubreddit('pics')
    signIn('alice')
    await getSubreddit('aww')
    expect(paths).toHaveLength(3)
    await getSubreddit('pics')
    expect(paths).toHaveLength(4)
  })

  it('reads Reddit for a check a write depends on', async () => {
    const paths = fakeReddit()
    await getSubreddit('pics')
    await cache.uncached(() => getSubreddit('pics'))
    expect(paths).toHaveLength(2)
  })
})

describe('user flair', () => {
  /** Alice wears a flair, which her own about says. Nobody else's does. */
  function flairedReddit(refuse = false) {
    let flair: string | null = 'Old frond'
    const paths = fakeReddit({
      about: (name, token) =>
        community(name, {
          user_flair_enabled_in_sr: true,
          can_assign_user_flair: true,
          user_flair_text: token === 'token-alice' ? flair : null,
          user_flair_richtext: [],
        }),
      reply: (path) => {
        if (!path.endsWith('/api/selectflair')) return undefined
        if (refuse) return new Response('{}', { status: 500 })
        flair = flair === 'Old frond' ? 'New frond' : null
        return Response.json({ json: { errors: [] } })
      },
    })
    return paths
  }
  const worn = async () => (await getCommunityPanel('ferns'))?.userFlair?.flair?.text ?? null

  it('is new on the next read after it is set, and gone after it is cleared', async () => {
    flairedReddit()
    expect(await worn()).toBe('Old frond')
    await selectUserFlair('Ferns', 'tpl-1')
    expect(await worn()).toBe('New frond')
    await selectUserFlair('ferns', null)
    expect(await worn()).toBeNull()
  })

  it('drops that one community for that one reader, even when the write fails', async () => {
    const paths = flairedReddit(true)
    await getSubreddit('ferns')
    await getSubreddit('mosses')
    signIn('bob')
    await getSubreddit('ferns')
    signIn('alice')
    await expect(selectUserFlair('ferns', 'tpl-1')).rejects.toBeInstanceOf(RedditApiError)
    await getSubreddit('ferns')
    await getSubreddit('mosses')
    signIn('bob')
    await getSubreddit('ferns')
    expect(count(paths, '/r/ferns/about')).toBe(3)
    expect(count(paths, '/r/mosses/about')).toBe(1)
  })

  it('is never in anything shared between readers', async () => {
    const paths = flairedReddit()
    expect(await worn()).toBe('Old frond')
    const card = await getHoverCard('subreddit', 'ferns')
    signIn('bob')
    // The rules are shared, and the card is: neither carries what Alice wears.
    const panel = await getCommunityPanel('ferns')
    const shared = await getHoverCard('subreddit', 'ferns')
    expect(count(paths, '/r/ferns/about/rules')).toBe(1)
    expect(shared).toBe(card)
    expect(JSON.stringify([panel, shared])).not.toContain('Old frond')
  })
})

describe('signing out and in', () => {
  it('forgets at sign-out, so the next sign-in in the browser reads its own', async () => {
    const { signOut } = await import('@/app/actions/auth')
    const { REFRESH_COOKIE, sealRefresh } = await import('@/lib/auth/cookies')
    const paths = byToken()
    await names()
    jar.current = fakeCookieJar({
      [REFRESH_COOKIE]: await sealRefresh({
        v: 1,
        refreshToken: 'rt',
        username: 'alice',
        scope: '',
      }),
    })
    // Revoking the token is a fetch too.
    const reads = globalThis.fetch
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('')),
    )
    await expect(signOut()).rejects.toBeDefined()
    expect(processMap('reader-cache').size).toBe(0)
    vi.stubGlobal('fetch', reads)
    signIn('bob')
    expect(await names()).toEqual(['club_bob'])
    signIn('alice')
    expect(await names()).toEqual(['club_alice'])
    expect(count(paths, LIST)).toBe(3)
  })

  it('forgets a dead session’s reader at the signout route', async () => {
    const { GET } = await import('@/app/api/auth/signout/route')
    const { ACCESS_COOKIE, REFRESH_COOKIE, sealAccess, sealRefresh } =
      await import('@/lib/auth/cookies')
    const { NextRequest } = await import('next/server')
    fakeReddit()
    await names()
    const sealed = await sealRefresh({ v: 1, refreshToken: 'rt', username: 'alice', scope: '' })
    const access = await sealAccess({ accessToken: 'at', expiresAt: Date.now() + 60_000 })
    // Reddit turns the token down, so the session is dead.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 401 })),
    )
    await GET(
      new NextRequest('https://localhost:3000/api/auth/signout', {
        headers: { cookie: `${ACCESS_COOKIE}=${access}; ${REFRESH_COOKIE}=${sealed}` },
      }),
    )
    expect(processMap('reader-cache').size).toBe(0)
  })

  it('starts a sign-in from Reddit, for the new account and the one it replaces', async () => {
    const { GET } = await import('@/app/api/auth/callback/reddit/route')
    const { OAUTH_COOKIE, REFRESH_COOKIE, sealOAuthState, sealRefresh } =
      await import('@/lib/auth/cookies')
    const { NextRequest } = await import('next/server')
    fakeReddit()
    await names()
    signIn('bob')
    await names()
    signIn('carol')
    await names()
    const state = 's'.repeat(43)
    const old = await sealRefresh({ v: 1, refreshToken: 'rt', username: 'alice', scope: '' })
    const cookie = `${OAUTH_COOKIE}=${await sealOAuthState({ state, next: '/home' })}; ${REFRESH_COOKIE}=${old}`
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) =>
        Response.json(
          String(url).includes('access_token')
            ? {
                access_token: 'at',
                token_type: 'bearer',
                expires_in: 3600,
                scope: 'read',
                refresh_token: 'rt2',
              }
            : { name: 'bob' },
        ),
      ),
    )
    await GET(
      new NextRequest(`https://localhost:3000/api/auth/callback/reddit?code=c&state=${state}`, {
        headers: { cookie },
      }),
    )
    expect([...processMap('reader-cache').keys()]).toEqual([
      expect.stringMatching(/^carol\n[0-9a-f]{64}\nsubscriptions$/),
    ])
  })
})

describe('lifetimes', () => {
  it('shows an old list while it reads it again after the response', async () => {
    let joined = 'before'
    const paths = fakeReddit({ joined: () => [joined] })
    await names()
    joined = 'after'
    advance(cache.LIST_FRESH_MS)
    expect(await names()).toEqual(['before'])
    expect(await names()).toEqual(['before'])
    expect(later).toHaveLength(1)
    await runLater()
    expect(await names()).toEqual(['after'])
    expect(count(paths, LIST)).toBe(2)
  })

  it('reads at once when the list is too old to show', async () => {
    const paths = fakeReddit()
    await names()
    advance(cache.LIST_STALE_MS)
    await names()
    expect(count(paths, LIST)).toBe(2)
    expect(after).not.toHaveBeenCalled()
  })

  it('reads at once where nothing can be done after the response', async () => {
    const paths = fakeReddit()
    await names()
    advance(cache.LIST_FRESH_MS)
    after.mockImplementationOnce(() => {
      throw new Error('outside a request')
    })
    await names()
    expect(count(paths, LIST)).toBe(2)
  })

  it('tries again after a failed refresh, keeping the old list', async () => {
    let failing = false
    fakeReddit({ reply: () => (failing ? new Response('{}', { status: 500 }) : undefined) })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await names()
    failing = true
    advance(cache.LIST_FRESH_MS)
    await names()
    await runLater()
    expect(await names()).toEqual(['pics'])
    expect(later).toHaveLength(1)
  })

  it('reads a community again after two minutes, and shows nothing older', async () => {
    const paths = fakeReddit()
    await getSubreddit('pics')
    advance(cache.ABOUT_MS)
    await getSubreddit('pics')
    expect(paths).toHaveLength(2)
    expect(after).not.toHaveBeenCalled()
  })

  it.each([
    ['/subreddits', getMySubscriptions, LIST],
    ['/subreddits?tab=people', getMySubscriptions, LIST],
    ['/multis', getMyMultis, '/api/multi/mine'],
    ['/multis/news', getMyMultis, '/api/multi/mine'],
  ])('answers from the saved copy on %s', async (path, read, endpoint) => {
    const paths = fakeReddit()
    await read()
    session.path = path
    await read()
    expect(count(paths, endpoint)).toBe(1)
  })

  it('keeps a bounded number of entries, the least recently used going first', async () => {
    for (let i = 0; i < cache.MAX_ENTRIES; i += 1) {
      await cache.readThrough(`r${i}`, 'me', async () => i, { freshMs: 1000 })
    }
    await cache.readThrough('r0', 'me', async () => 0, { freshMs: 1000 })
    await cache.readThrough('new', 'me', async () => 0, { freshMs: 1000 })
    const kept = processMap('reader-cache')
    expect(kept.size).toBe(cache.MAX_ENTRIES)
    expect(kept.has('r0\nme')).toBe(true)
    expect(kept.has('r1\nme')).toBe(false)
  })
})
