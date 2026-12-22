import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

vi.mock('@/lib/reddit/reads', async () => {
  const { RedditRateLimitError } = await import('@/lib/reddit/errors')
  return {
    getMySubscriptions: vi.fn(async () => {
      throw new RedditRateLimitError(106)
    }),
    getMyMultis: vi.fn(async () => []),
  }
})
vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => 'bob') }))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }))
vi.mock('next/navigation', () => ({
  usePathname: () => '/home',
  useRouter: () => ({ refresh: vi.fn() }),
  unstable_rethrow: vi.fn(),
}))

const { AppSidebar } = await import('@/components/shell/app-sidebar')

describe('the sidebar under a rate limit', () => {
  it('shows the wait and a locked Try again', async () => {
    const html = await renderServer(<AppSidebar />, { progressiveChunkSize: Infinity })
    expect(html).toContain('Reddit is asking us to slow down')
    expect(html).toContain('Try again in <!-- -->106 seconds<!-- -->.')
    expect(html).toMatch(/<button [^>]*aria-disabled="true"[^>]*>Try again<\/button>/)
    expect(html).not.toContain('Reddit may be busy')
  })
})
