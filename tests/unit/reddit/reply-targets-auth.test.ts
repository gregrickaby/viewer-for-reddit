import { beforeEach, describe, expect, it, vi } from 'vitest'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const requireAuth = vi.fn()
vi.mock('@/lib/auth/session', () => ({ requireAuth }))

const { getReplyTargets } = await import('@/lib/reddit/reply-targets')

beforeEach(() => {
  redditFetch.mockReset()
  requireAuth.mockReset()
})

describe('getReplyTargets without a session', () => {
  it('lets the sign-in redirect through instead of reading "replied"', async () => {
    const redirect = new Error('NEXT_REDIRECT')
    requireAuth.mockRejectedValue(redirect)
    await expect(getReplyTargets(['t1_p1'])).rejects.toBe(redirect)
    expect(redditFetch).not.toHaveBeenCalled()
  })
})
