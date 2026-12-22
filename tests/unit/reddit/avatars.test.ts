import { beforeEach, describe, expect, it, vi } from 'vitest'

const redditFetch = vi.fn()
vi.mock('@/lib/reddit/client', () => ({ redditFetch }))
const auth = {
  accessToken: 'tok',
  username: 'fixture_user',
  scopes: undefined as string[] | undefined,
}
const requireAuth = vi.fn(async () => ({ ...auth }))
vi.mock('@/lib/auth/session', () => ({ requireAuth }))
const warn = vi.fn()
vi.mock('@/lib/logger', () => ({ logger: { warn, info: vi.fn(), error: vi.fn() } }))

const { AVATAR_TTL_MS, clearAvatarCache, loadAvatars } = await import('@/lib/reddit/avatars')
const { recordRateLimit, resetRateLimit } = await import('@/lib/reddit/rate-limit')
const { RedditForbiddenError, RedditApiError } = await import('@/lib/reddit/errors')

const picture = (id: string) => `https://styles.redditmedia.com/${id}.png`

/** Answers for every id asked about, but those in `missing`, as Reddit leaves unknown ones out. */
function answer(missing: string[] = []) {
  redditFetch.mockImplementation(async (_path: string, { query }: { query: { ids: string } }) =>
    Object.fromEntries(
      query.ids
        .split(',')
        .filter((id) => !missing.includes(id))
        .map((id) => [id, { profile_img: picture(id), profile_over_18: id === 't2_adult' }]),
    ),
  )
}

const asked = () => redditFetch.mock.calls.map((call) => call[1].query.ids.split(',') as string[])

beforeEach(() => {
  redditFetch.mockReset()
  warn.mockReset()
  requireAuth.mockClear()
  clearAvatarCache()
  resetRateLimit()
  auth.scopes = undefined
  answer()
})

describe('loadAvatars', () => {
  it('asks once for all the authors of a page, each once', async () => {
    const avatars = await loadAvatars(['t2_a', 't2_b', 't2_a', null, undefined, 't2_b'])
    expect(await avatars('t2_a')).toEqual({ src: picture('t2_a'), nsfw: false })
    expect(await avatars('t2_b')).toEqual({ src: picture('t2_b'), nsfw: false })
    expect(redditFetch).toHaveBeenCalledTimes(1)
    expect(redditFetch).toHaveBeenCalledWith('/api/user_data_by_account_ids', {
      token: 'tok',
      query: { ids: 't2_a,t2_b' },
      signal: expect.any(AbortSignal),
    })
  })

  it('takes one call per 100 distinct authors', async () => {
    const ids = Array.from({ length: 250 }, (_, index) => `t2_u${index}`)
    const avatars = await loadAvatars([...ids, ...ids])
    await avatars('t2_u249')
    expect(asked().map((batch) => batch.length)).toEqual([100, 100, 50])
  })

  it("doesn't ask again about someone already known, unknown accounts included", async () => {
    answer(['t2_gone'])
    const first = await loadAvatars(['t2_a', 't2_gone'])
    expect(await first('t2_gone')).toBeNull()
    const second = await loadAvatars(['t2_a', 't2_gone', 't2_new'])
    // Known ones come back at once, with nothing to wait for.
    expect(second('t2_a')).toEqual({ src: picture('t2_a'), nsfw: false })
    expect(second('t2_gone')).toBeNull()
    await second('t2_new')
    expect(asked()).toEqual([['t2_a', 't2_gone'], ['t2_new']])
  })

  it('asks again once a picture is old', async () => {
    vi.useFakeTimers()
    try {
      await (
        await loadAvatars(['t2_a'])
      )('t2_a')
      vi.advanceTimersByTime(AVATAR_TTL_MS)
      await (
        await loadAvatars(['t2_a'])
      )('t2_a')
      expect(redditFetch).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it("doesn't wait for Reddit before handing back the lookup", async () => {
    let settle: (value: unknown) => void = () => {}
    redditFetch.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    const avatars = await loadAvatars(['t2_a'])
    const found = avatars('t2_a')
    expect(found).toBeInstanceOf(Promise)
    settle({ t2_a: { profile_img: picture('t2_a') } })
    expect(await found).toEqual({ src: picture('t2_a'), nsfw: false })
  })

  it('marks an NSFW profile', async () => {
    const avatars = await loadAvatars(['t2_adult'])
    expect(await avatars('t2_adult')).toEqual({ src: picture('t2_adult'), nsfw: true })
  })

  it('has no picture for an address off the media hosts, an empty one, or a malformed entry', async () => {
    redditFetch.mockResolvedValue({
      t2_a: { profile_img: 'https://evil.example/a.png' },
      t2_b: { profile_img: '' },
      t2_c: 'nonsense',
    })
    const avatars = await loadAvatars(['t2_a', 't2_b', 't2_c'])
    for (const id of ['t2_a', 't2_b', 't2_c']) expect(await avatars(id)).toBeNull()
  })

  it('never sends anything that is not an account id', async () => {
    const avatars = await loadAvatars(['t1_abc', 't2_a,t2_b', 't2_../me', 'spez'])
    expect(avatars('spez')).toBeNull()
    expect(redditFetch).not.toHaveBeenCalled()
    expect(requireAuth).not.toHaveBeenCalled()
  })

  it('keeps the icon when a call fails, saves nothing, and logs only the error name', async () => {
    redditFetch.mockRejectedValueOnce(new RedditApiError('Reddit returned 500', 500))
    const avatars = await loadAvatars(['t2_a'])
    expect(await avatars('t2_a')).toBeNull()
    expect(warn).toHaveBeenCalledWith('[reddit:avatars] read failed', { error: 'RedditApiError' })
    expect(await (await loadAvatars(['t2_a']))('t2_a')).not.toBeNull()
  })

  it('waits out a slow server, and saves nothing from a read it gives up on', async () => {
    vi.useFakeTimers()
    // The fake clock can't drive the real `AbortSignal.timeout`.
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController()
      setTimeout(() => controller.abort(new DOMException('slow', 'TimeoutError')), ms)
      return controller.signal
    })
    const answersAfter = (ms: number) =>
      redditFetch.mockImplementation(
        (_path: string, { signal }: { signal: AbortSignal }) =>
          new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason))
            setTimeout(() => resolve({ t2_a: { profile_img: picture('t2_a') } }), ms)
          }),
      )
    try {
      answersAfter(60_000)
      const givenUp = (await loadAvatars(['t2_a']))('t2_a')
      await vi.advanceTimersByTimeAsync(60_000)
      expect(await givenUp).toBeNull()

      answersAfter(5000)
      const slow = (await loadAvatars(['t2_a']))('t2_a')
      await vi.advanceTimersByTimeAsync(5000)
      expect(await slow).toEqual({ src: picture('t2_a'), nsfw: false })
    } finally {
      timeout.mockRestore()
      vi.useRealTimers()
    }
  })

  it('logs nothing when Reddit refuses', async () => {
    redditFetch.mockRejectedValue(new RedditForbiddenError('unknown'))
    expect(await (await loadAvatars(['t2_a']))('t2_a')).toBeNull()
    expect(warn).not.toHaveBeenCalled()
  })

  it('makes no call for a sign-in without the permission', async () => {
    auth.scopes = ['identity', 'read']
    expect((await loadAvatars(['t2_a']))('t2_a')).toBeNull()
    expect(redditFetch).not.toHaveBeenCalled()
  })

  it('leaves the last requests of the window to page loads', async () => {
    recordRateLimit(
      'tok',
      new Headers({ 'x-ratelimit-remaining': '10', 'x-ratelimit-reset': '30' }),
    )
    expect((await loadAvatars(['t2_a']))('t2_a')).toBeNull()
    expect(redditFetch).not.toHaveBeenCalled()
  })
})
