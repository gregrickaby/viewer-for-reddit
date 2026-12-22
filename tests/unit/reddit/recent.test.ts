import { beforeEach, describe, expect, it, vi } from 'vitest'

import { RECENT_COOKIE } from '@/lib/recent-posts'
import { fakeCookieJar, type FakeCookieJar } from '@/tests/helpers/cookie-jar'
import { samples } from '@/tests/helpers/fixtures'

const jar: { current: FakeCookieJar } = { current: fakeCookieJar() }
const reader = { name: 'spez' as string | null }
const redditFetch = vi.fn()
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => jar.current) }))
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  getUsername: vi.fn(async () => reader.name),
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: reader.name })),
}))

const { getRecentIds, getRecentPosts, readerTag } = await import('@/lib/reddit/recent')

const links = samples('Link').slice(0, 2)
const listing = (items: unknown[]) => ({
  kind: 'Listing',
  data: { after: null, before: null, children: items.map((data) => ({ kind: 't3', data })) },
})

function remember(ids: string[], username = 'spez') {
  jar.current = fakeCookieJar({ [RECENT_COOKIE]: [readerTag(username), ...ids].join('.') })
}

beforeEach(() => {
  reader.name = 'spez'
  jar.current = fakeCookieJar()
  redditFetch.mockReset()
})

describe('readerTag', () => {
  it('is the same for one account and differs between accounts, without the name', () => {
    expect(readerTag('Spez')).toBe(readerTag('spez'))
    expect(readerTag('spez')).not.toBe(readerTag('kn0thing'))
    expect(readerTag('spez')).toMatch(/^[\w-]{22}$/)
    expect(readerTag('spez').toLowerCase()).not.toContain('spez')
  })
})

describe('getRecentPosts', () => {
  it('reads every remembered post in one call, newest first', async () => {
    const [first, second] = links.map((link) => String(link.id))
    remember([second!, first!])
    redditFetch.mockResolvedValue(listing(links))

    const posts = await getRecentPosts()

    expect(redditFetch).toHaveBeenCalledTimes(1)
    expect(redditFetch).toHaveBeenCalledWith('/api/info', {
      token: 'tok',
      query: { id: `t3_${second},t3_${first}` },
    })
    expect(posts.map((post) => post.id)).toEqual([second, first])
  })

  it('asks for posts and their communities in one call, and takes the icon from the community', async () => {
    const [first, second] = links.map((link) => ({
      ...link,
      id: String(link.id),
      subreddit_id: 't5_abc12',
    }))
    const community = {
      ...samples('Subreddit')[0]!,
      id: 'abc12',
      name: 't5_abc12',
      community_icon: 'https://styles.redditmedia.com/icon.png?a=1&amp;b=2',
      primary_color: '#ff4500',
      over18: true,
    }
    remember([`${first!.id}-abc12`, `${second!.id}-abc12`])
    redditFetch.mockResolvedValue({
      kind: 'Listing',
      data: {
        children: [
          { kind: 't3', data: first },
          { kind: 't3', data: second },
          { kind: 't5', data: community },
        ],
      },
    })

    const posts = await getRecentPosts()

    expect(redditFetch).toHaveBeenCalledTimes(1)
    expect(redditFetch).toHaveBeenCalledWith('/api/info', {
      token: 'tok',
      query: { id: `t3_${first!.id},t3_${second!.id},t5_abc12` },
    })
    expect(posts).toHaveLength(2)
    expect(posts[0]).toMatchObject({
      communityIcon: 'https://styles.redditmedia.com/icon.png?a=1&b=2',
      communityColor: '#ff4500',
      communityNsfw: true,
    })
  })

  it('keeps the generic icon for a cookie written without community ids', async () => {
    remember([String(links[0]!.id)])
    redditFetch.mockResolvedValue(listing([links[0]]))

    const [post] = await getRecentPosts()

    expect(post!.communityIcon).toBeUndefined()
    expect(redditFetch.mock.calls[0]![1]!.query.id).toBe(`t3_${links[0]!.id}`)
  })

  it('leaves out missing, removed and deleted posts', async () => {
    const [first, second] = links
    remember([String(first!.id), String(second!.id), 'gone'])
    redditFetch.mockResolvedValue(
      listing([{ ...first, removed_by_category: 'deleted' }, { ...second }]),
    )

    const posts = await getRecentPosts()

    expect(posts.map((post) => post.id)).toEqual([second!.id])
  })

  it.each([
    ['no cookie', () => {}],
    ["another account's cookie", () => remember(['abc'], 'kn0thing')],
    ['a tampered cookie', () => remember(['abc', '../../me'])],
    ['a tampered community id', () => remember(['abc-../../me'])],
    [
      'no session',
      () => {
        remember(['abc'])
        reader.name = null
      },
    ],
  ])('makes no call with %s', async (_name, arrange) => {
    arrange()
    expect(await getRecentIds()).toEqual([])
    expect(await getRecentPosts()).toEqual([])
    expect(redditFetch).not.toHaveBeenCalled()
  })
})
