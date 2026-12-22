import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeCookieJar } from '@/tests/helpers/cookie-jar'

const jar = { current: fakeCookieJar() }
const refresh = vi.fn()
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => jar.current) }))
vi.mock('next/cache', () => ({ refresh, io: vi.fn(async () => {}) }))

const { setBlurNsfw, setFeedView, setTheme } = await import('@/app/actions/settings')
const { getSettings } = await import('@/lib/settings')
const { requestTime } = await import('@/lib/request-time')

const form = (key: string, value: string) => {
  const data = new FormData()
  data.set(key, value)
  return data
}

beforeEach(() => {
  jar.current = fakeCookieJar()
  refresh.mockClear()
})

describe('setBlurNsfw', () => {
  it('sets an httpOnly one-year cookie and re-renders', async () => {
    expect(await setBlurNsfw(form('blur', 'off'))).toEqual({ ok: true, data: { blur: false } })
    expect(jar.current.set).toHaveBeenCalledWith(
      'rv_blur_nsfw',
      'off',
      expect.objectContaining({ httpOnly: true, maxAge: 31_536_000 }),
    )
    expect(refresh).toHaveBeenCalledOnce()
    expect(await setBlurNsfw(form('blur', 'on'))).toMatchObject({ data: { blur: true } })
  })

  it('rejects anything else', async () => {
    expect((await setBlurNsfw(form('blur', 'maybe'))).ok).toBe(false)
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('setFeedView', () => {
  it('sets an httpOnly one-year cookie and re-renders', async () => {
    expect(await setFeedView(form('view', 'compact'))).toEqual({
      ok: true,
      data: { view: 'compact' },
    })
    expect(jar.current.set).toHaveBeenCalledWith(
      'rv_feed_view',
      'compact',
      expect.objectContaining({
        httpOnly: true,
        maxAge: 31_536_000,
        sameSite: 'lax',
        secure: true,
      }),
    )
    expect(refresh).toHaveBeenCalledOnce()
    expect(await setFeedView(form('view', 'card'))).toMatchObject({ data: { view: 'card' } })
  })

  it('rejects unknown input without writing', async () => {
    expect((await setFeedView(form('view', 'grid'))).ok).toBe(false)
    expect((await setFeedView(new FormData())).ok).toBe(false)
    expect((await setFeedView({} as FormData)).ok).toBe(false)
    expect(jar.current.set).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('setTheme', () => {
  it('sets a one-year cookie the head script can read', async () => {
    expect((await setTheme(form('theme', 'dark'))).ok).toBe(true)
    expect(jar.current.set).toHaveBeenCalledWith(
      'rv_theme',
      'dark',
      expect.objectContaining({ httpOnly: false, maxAge: 31_536_000, secure: true }),
    )
  })

  it('takes the pressed row over the radio still checked', async () => {
    const data = form('theme', 'dark')
    data.set('pick', 'light')
    await setTheme(data)
    expect(jar.current.set).toHaveBeenCalledWith('rv_theme', 'light', expect.anything())
  })

  it('rejects unknown input without writing', async () => {
    expect((await setTheme(form('theme', 'neon'))).ok).toBe(false)
    expect((await setTheme({} as FormData)).ok).toBe(false)
    expect(jar.current.set).not.toHaveBeenCalled()
  })
})

describe('getSettings', () => {
  it('defaults to the system theme with blur off', async () => {
    expect(await getSettings()).toEqual({
      theme: 'system',
      blurNsfw: false,
      feedView: 'card',
    })
  })

  it('reads saved values and ignores junk', async () => {
    jar.current = fakeCookieJar({ rv_theme: 'light', rv_blur_nsfw: 'on', rv_feed_view: 'compact' })
    expect(await getSettings()).toEqual({
      theme: 'light',
      blurNsfw: true,
      feedView: 'compact',
    })
    jar.current = fakeCookieJar({ rv_theme: 'neon', rv_blur_nsfw: 'nope', rv_feed_view: 'list' })
    expect(await getSettings()).toEqual({
      theme: 'system',
      blurNsfw: false,
      feedView: 'card',
    })
  })
})

describe('requestTime', () => {
  it('reads the clock after io()', async () => {
    const before = Date.now()
    expect(await requestTime()).toBeGreaterThanOrEqual(before)
  })
})

describe('a cookie that cannot be written', () => {
  it('comes back as a result, not a throw', async () => {
    jar.current.set.mockImplementationOnce(() => {
      throw new Error('nope')
    })
    expect((await setBlurNsfw(form('blur', 'on'))).ok).toBe(false)
  })
})
