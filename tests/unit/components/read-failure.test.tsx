import type * as Navigation from 'next/navigation'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ refresh: vi.fn() }),
}))

const { logger } = await import('@/lib/logger')
const { readFailure } = await import('@/components/feed/read-failure')
const { RedditForbiddenError, RedditRateLimitError, RedditApiError } =
  await import('@/lib/reddit/errors')

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }))

describe('readFailure', () => {
  beforeEach(() => vi.mocked(logger.warn).mockClear())

  it('says how long to wait on a rate limit, with a retry', async () => {
    const html = await renderServer(readFailure(new RedditRateLimitError(7)))
    expect(html).toContain('Reddit is asking us to slow down')
    expect(html).toContain('Try again in <!-- -->7 seconds<!-- -->.')
    expect(html).toContain('Try again</button>')
    expect(html).toContain('role="alert"')
    expect(logger.warn).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledWith(expect.any(String), { resetSeconds: 7 })
  })

  it('draws a forbidden community with its reason', async () => {
    const html = await renderServer(readFailure(new RedditForbiddenError('private')))
    expect(html).toContain('This community is private')
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('rethrows what a section cannot show', () => {
    expect(() => readFailure(new RedditApiError('boom', 500))).toThrow('boom')
  })
})
