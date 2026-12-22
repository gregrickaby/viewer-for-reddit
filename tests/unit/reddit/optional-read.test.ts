import { notFound, redirect } from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const warn = vi.fn()
vi.mock('@/lib/logger', () => ({ logger: { warn, info: vi.fn(), error: vi.fn() } }))

const { optionalRead } = await import('@/lib/reddit/optional-read')
const { RedditAuthError, RedditRateLimitError } = await import('@/lib/reddit/errors')

beforeEach(() => {
  warn.mockClear()
})

describe('optionalRead', () => {
  it('returns the value and logs nothing', async () => {
    await expect(optionalRead('thing', async () => 'value', 'fallback')).resolves.toBe('value')
    expect(warn).not.toHaveBeenCalled()
  })

  it('rethrows a redirect without a warning', async () => {
    await expect(
      optionalRead('thing', async () => redirect('/'), 'fallback'),
    ).rejects.toMatchObject({ digest: expect.stringContaining('NEXT_REDIRECT') })
    expect(warn).not.toHaveBeenCalled()
  })

  it('rethrows notFound without a warning', async () => {
    await expect(optionalRead('thing', async () => notFound(), 'fallback')).rejects.toMatchObject({
      digest: expect.stringContaining('NEXT_HTTP_ERROR_FALLBACK;404'),
    })
    expect(warn).not.toHaveBeenCalled()
  })

  it('gives the fallback without a warning when the session has expired', async () => {
    const read = async () => {
      throw new RedditAuthError()
    }
    await expect(optionalRead('thing', read, 'fallback')).resolves.toBe('fallback')
    expect(warn).not.toHaveBeenCalled()
  })

  it('warns with only the error name when Reddit rate limits the read', async () => {
    const read = async () => {
      throw new RedditRateLimitError(30)
    }
    await expect(optionalRead('thing', read, 'fallback')).resolves.toBe('fallback')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith('[reddit:thing] read failed', {
      error: 'RedditRateLimitError',
    })
  })

  it('logs unknown for a thrown value that is not an Error', async () => {
    const read = async () => {
      throw 'secret text'
    }
    await expect(optionalRead('thing', read, 'fallback')).resolves.toBe('fallback')
    expect(warn).toHaveBeenCalledWith('[reddit:thing] read failed', { error: 'unknown' })
  })
})
