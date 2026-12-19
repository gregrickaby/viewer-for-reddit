import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Auth } from '@/lib/auth/session'

const redditFetch = vi.fn<(path: string, request: unknown) => Promise<unknown>>(async () => ({}))
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const auth = { current: { accessToken: 'tok', username: 'me' } as Auth }
vi.mock('@/lib/auth/session', () => ({
  SessionUnavailableError: class extends Error {},
  requireAuth: vi.fn(async () => auth.current),
}))
vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))

const { RedditScopeError } = await import('@/lib/reddit/errors')
const { reportPost, setPostFollowed, setPostHidden } = await import('@/lib/reddit/writes')
const { setHidden, report } = await import('@/app/actions/things')

const form = (values: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) data.set(key, value)
  return data
}

beforeEach(() => {
  redditFetch.mockClear()
  auth.current = { accessToken: 'tok', username: 'me', scopes: ['identity', 'report'] }
})

describe('a sign-in without the report permission', () => {
  beforeEach(() => {
    auth.current = { accessToken: 'tok', username: 'me', scopes: ['identity', 'vote'] }
  })

  it('cannot hide, unhide or report, and Reddit is not asked', async () => {
    await expect(setPostHidden('t3_abc', true)).rejects.toBeInstanceOf(RedditScopeError)
    await expect(setPostHidden('t3_abc', false)).rejects.toBeInstanceOf(RedditScopeError)
    await expect(reportPost('t3_abc', 'Spam')).rejects.toBeInstanceOf(RedditScopeError)
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('can still follow a post', async () => {
    await setPostFollowed('t3_abc', true)
    expect(redditFetch).toHaveBeenCalledWith(
      '/api/follow_post',
      expect.objectContaining({ form: { fullname: 't3_abc', follow: true } }),
    )
  })

  it('reaches the page as a result that leads to signing in again, not as a sign-out', async () => {
    const hidden = await setHidden(form({ id: 't3_abc', hidden: 'true' }))
    const reported = await report(form({ id: 't3_abc', reason: 'Spam' }))
    for (const result of [hidden, reported]) {
      expect(result).toMatchObject({ ok: false, error: { code: 'SCOPE' } })
    }
  })
})

describe('a report Reddit refuses inside a 200 response', () => {
  it("is a failure, so the card stays and Reddit's words stay out", async () => {
    redditFetch.mockResolvedValueOnce({
      json: { errors: [['RATELIMIT', 'the butler did it', 'ratelimit']] },
    })
    const result = await report(form({ id: 't3_abc', reason: 'Spam' }))
    expect(result).toMatchObject({ ok: false })
    expect(JSON.stringify(result)).not.toContain('the butler did it')
  })

  it('asks Reddit for the json envelope', async () => {
    redditFetch.mockResolvedValueOnce({ json: { errors: [] } })
    await reportPost('t3_abc', 'Spam')
    expect(redditFetch).toHaveBeenCalledWith(
      '/api/report',
      expect.objectContaining({ form: { api_type: 'json', thing_id: 't3_abc', reason: 'Spam' } }),
    )
  })
})

describe('a sign-in with the report permission', () => {
  it('hides, unhides and reports', async () => {
    await setPostHidden('t3_abc', true)
    await setPostHidden('t3_abc', false)
    redditFetch.mockResolvedValue({ json: { errors: [] } })
    await reportPost('t3_abc', 'Spam')
    expect(redditFetch.mock.calls.map(([path]) => path)).toEqual([
      '/api/hide',
      '/api/unhide',
      '/api/report',
    ])
  })
})
