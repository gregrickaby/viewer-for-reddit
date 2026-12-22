import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'
import { postView } from '@/tests/helpers/views'

const getRecentPosts = vi.fn()
vi.mock('@/lib/reddit/recent', () => ({ getRecentIds: vi.fn(), getRecentPosts }))
vi.mock('@/lib/settings', () => ({ getSettings: vi.fn(async () => ({ blurNsfw: false })) }))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1_700_003_600_000) }))
vi.mock('@/app/actions/recent', () => ({ clearRecentPosts: vi.fn() }))

const { loadRecentPosts } = await import('@/app/actions/recent-box')
const { RedditAuthError } = await import('@/lib/reddit/errors')

beforeEach(() => {
  getRecentPosts.mockReset()
})

describe('loadRecentPosts', () => {
  it('renders the box on the server, with one read', async () => {
    getRecentPosts.mockResolvedValue([postView()])
    const result = await loadRecentPosts()
    expect(result.ok).toBe(true)
    const out = await renderServer(<>{result.ok && result.data}</>)
    expect(out).toContain('aria-label="Recent posts"')
    expect(out).toContain('href="/r/pics/comments/abc/a_post"')
    expect(getRecentPosts).toHaveBeenCalledTimes(1)
  })

  it('answers with no box when there is nothing to show', async () => {
    getRecentPosts.mockResolvedValue([])
    expect(await loadRecentPosts()).toEqual({ ok: true, data: null })
  })

  it.each([
    ['the read fails', new Error('down')],
    ['the session ended', new RedditAuthError()],
  ])('answers with a failure, without signing out, when %s', async (_name, error) => {
    getRecentPosts.mockRejectedValue(error)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await loadRecentPosts()).toMatchObject({ ok: false })
  })
})
