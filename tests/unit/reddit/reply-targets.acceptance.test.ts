import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sample } from '@/tests/helpers/fixtures'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
vi.mock('@/lib/auth/session', () => ({
  requireAuth: vi.fn(async () => ({ accessToken: 'tok', username: 'fixture_user' })),
}))

const { getReplyTargets } = await import('@/lib/reddit/reply-targets')
const { EXTRA_RESERVE, MIN_REMAINING, recordRateLimit, resetRateLimit, secondsUntilAllowed } =
  await import('@/lib/reddit/rate-limit')

beforeEach(() => {
  redditFetch.mockReset()
  resetRateLimit()
})

describe('getReplyTargets on a low request budget', () => {
  it('leaves what remains to page loads, and names nobody', async () => {
    const remaining = Math.floor((MIN_REMAINING + EXTRA_RESERVE) / 2)
    recordRateLimit(
      'tok',
      new Headers({
        'x-ratelimit-remaining': String(remaining),
        'x-ratelimit-reset': '300',
      }),
    )
    expect(secondsUntilAllowed('tok')).toBe(0)
    expect(secondsUntilAllowed('tok', Date.now(), EXTRA_RESERVE)).toBeGreaterThan(0)

    const names = await getReplyTargets(['t1_p1'])

    expect(redditFetch).not.toHaveBeenCalled()
    expect(names.size).toBe(0)
  })

  it('asks and names the parents while the budget is above the reserve', async () => {
    recordRateLimit(
      'tok',
      new Headers({
        'x-ratelimit-remaining': String(EXTRA_RESERVE + 10),
        'x-ratelimit-reset': '300',
      }),
    )
    const parent = { ...sample('Comment'), id: 'p1', name: 't1_p1', author: 'fernfan', replies: '' }
    redditFetch.mockResolvedValue({
      kind: 'Listing',
      data: { after: null, before: null, children: [{ kind: 't1', data: parent }] },
    })

    const names = await getReplyTargets(['t1_p1'])

    expect(redditFetch).toHaveBeenCalledOnce()
    expect(Object.fromEntries(names)).toEqual({ t1_p1: 'fernfan' })
  })
})
