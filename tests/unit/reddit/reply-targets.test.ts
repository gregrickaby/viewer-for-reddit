import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sample } from '@/tests/helpers/fixtures'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'fixture_user' })),
}))

const { getReplyTargets } = await import('@/lib/reddit/reply-targets')
const { RedditApiError } = await import('@/lib/reddit/errors')

const parent = (id: string, author: string) => ({
  kind: 't1',
  data: { ...sample('Comment'), id, name: `t1_${id}`, author, replies: '' },
})
const listing = (children: unknown[]) => ({
  kind: 'Listing',
  data: { after: null, before: null, children },
})

beforeEach(() => {
  redditFetch.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('getReplyTargets', () => {
  it('asks once for every parent, each id a single time, and maps id to author', async () => {
    redditFetch.mockResolvedValue(listing([parent('p1', 'fernfan'), parent('p2', 'ivydan')]))
    const names = await getReplyTargets(['t1_p1', 't1_p2', 't1_p1'])

    expect(redditFetch).toHaveBeenCalledTimes(1)
    expect(redditFetch).toHaveBeenCalledWith('/api/info', {
      token: 'tok',
      query: { id: 't1_p1,t1_p2' },
    })
    expect(Object.fromEntries(names)).toEqual({ t1_p1: 'fernfan', t1_p2: 'ivydan' })
  })

  it('resolves a parent with a 13-character id', async () => {
    redditFetch.mockResolvedValue(listing([parent('19ruo33ofgh8i', 'fernfan')]))
    const names = await getReplyTargets(['t1_19ruo33ofgh8i'])
    expect(Object.fromEntries(names)).toEqual({ t1_19ruo33ofgh8i: 'fernfan' })
  })

  it('makes no request when nothing is a comment parent', async () => {
    expect((await getReplyTargets([])).size).toBe(0)
    expect((await getReplyTargets(['t3_post1', 'not a name', 't1_'])).size).toBe(0)
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('leaves a missing parent out', async () => {
    redditFetch.mockResolvedValue(listing([parent('p1', 'fernfan')]))
    const names = await getReplyTargets(['t1_p1', 't1_gone'])
    expect(Object.fromEntries(names)).toEqual({ t1_p1: 'fernfan' })
  })

  it('leaves a deleted account out', async () => {
    redditFetch.mockResolvedValue(listing([parent('p1', '[deleted]')]))
    expect((await getReplyTargets(['t1_p1'])).size).toBe(0)
  })

  it('ignores a comment it did not ask for', async () => {
    redditFetch.mockResolvedValue(listing([parent('other', 'stranger')]))
    expect((await getReplyTargets(['t1_p1'])).size).toBe(0)
  })

  it('returns nothing, without throwing, when the request fails', async () => {
    redditFetch.mockImplementation(async () => {
      throw new RedditApiError('Reddit is down', 500)
    })
    expect((await getReplyTargets(['t1_p1'])).size).toBe(0)
  })

  it('returns nothing, without throwing, when the answer is not a listing', async () => {
    redditFetch.mockResolvedValue({ unexpected: true })
    expect((await getReplyTargets(['t1_p1'])).size).toBe(0)
  })
})
