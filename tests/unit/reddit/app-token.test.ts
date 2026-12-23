import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { withAppToken } from '@/lib/reddit/app-token'
import { RedditAuthError } from '@/lib/reddit/errors'
import { clearProcessMaps } from '@/lib/reddit/process-map'

const read = (token: string) => Promise.resolve(token)

/** Answers each token request with the next token: `token-1`, `token-2`, and so on. */
function mockTokens(expiresIn = 3600) {
  let count = 0
  const fetchMock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          access_token: `token-${++count}`,
          token_type: 'bearer',
          expires_in: expiresIn,
          scope: '*',
        }),
      ),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

beforeEach(() => {
  clearProcessMaps('app-token', 'app-token-request')
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("the app's token", () => {
  it('is kept until shortly before it expires', async () => {
    mockTokens(3600)
    expect(await withAppToken(read)).toBe('token-1')

    vi.advanceTimersByTime(3_500_000)
    expect(await withAppToken(read)).toBe('token-1')

    vi.advanceTimersByTime(50_000)
    expect(await withAppToken(read)).toBe('token-2')
  })

  it('is asked for once by readers who arrive together', async () => {
    const fetchMock = mockTokens()
    expect(await Promise.all([withAppToken(read), withAppToken(read)])).toEqual([
      'token-1',
      'token-1',
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('is replaced after Reddit answers 401', async () => {
    mockTokens()
    await expect(withAppToken(() => Promise.reject(new RedditAuthError()))).rejects.toThrow(
      RedditAuthError,
    )
    expect(await withAppToken(read)).toBe('token-2')
  })

  it('is kept when a read fails for another reason', async () => {
    mockTokens()
    await expect(withAppToken(() => Promise.reject(new Error('busy')))).rejects.toThrow('busy')
    expect(await withAppToken(read)).toBe('token-1')
  })

  it('is asked for again after Reddit refuses one', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"error":"unsupported_grant_type"}', { status: 400 })),
    )
    await expect(withAppToken(read)).rejects.toThrow('No app token')

    mockTokens()
    expect(await withAppToken(read)).toBe('token-1')
  })
})
