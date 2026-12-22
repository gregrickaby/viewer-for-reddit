import { beforeEach, describe, expect, it, vi } from 'vitest'

import { RECENT_COOKIE } from '@/lib/recent-posts'
import { fakeCookieJar, type FakeCookieJar } from '@/tests/helpers/cookie-jar'

const jar: { current: FakeCookieJar } = { current: fakeCookieJar() }
const refresh = vi.fn()
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => jar.current) }))
vi.mock('next/cache', () => ({ refresh }))

const { clearRecentPosts } = await import('@/app/actions/recent')

beforeEach(() => {
  jar.current = fakeCookieJar({ [RECENT_COOKIE]: 'tag.abc' })
})

describe('clearRecentPosts', () => {
  it('deletes the cookie and renders the page again', async () => {
    expect(await clearRecentPosts()).toEqual({ ok: true, data: undefined })
    expect(jar.current.delete).toHaveBeenCalledWith({
      name: RECENT_COOKIE,
      path: '/',
      secure: true,
    })
    expect(jar.current.store.has(RECENT_COOKIE)).toBe(false)
    expect(refresh).toHaveBeenCalled()
  })

  it('answers with a result when the cookie cannot be written', async () => {
    jar.current.delete.mockImplementationOnce(() => {
      throw new Error('no')
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await clearRecentPosts()).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } })
  })
})
