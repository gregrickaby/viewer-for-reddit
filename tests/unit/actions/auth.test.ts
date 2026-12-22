import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeCookieJar, type FakeCookieJar } from '@/tests/helpers/cookie-jar'

const jar: { current: FakeCookieJar } = { current: fakeCookieJar() }
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => jar.current) }))

const { signOut } = await import('@/app/actions/auth')
const { ACCESS_COOKIE, REFRESH_COOKIE, sealRefresh } = await import('@/lib/auth/cookies')

async function signedIn() {
  jar.current = fakeCookieJar({
    [ACCESS_COOKIE]: 'sealed-access',
    [REFRESH_COOKIE]: await sealRefresh({ v: 1, refreshToken: 'rt', username: 'u', scope: '' }),
  })
}

beforeEach(() => {
  jar.current = fakeCookieJar()
})

describe('signOut', () => {
  it('revokes the refresh token, clears cookies, and redirects home', async () => {
    await signedIn()
    const fetchMock = vi.fn(async () => new Response('', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(signOut()).rejects.toMatchObject({ digest: expect.stringContaining(';/;') })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit]
    expect(String(url)).toBe('https://www.reddit.test/api/v1/revoke_token')
    expect(String(init.body)).toBe('token=rt&token_type_hint=refresh_token')
    for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
      // A browser ignores a deletion of a `__Host-` cookie that is not Secure with Path=/.
      expect(name).toMatch(/^__Host-/)
      expect(jar.current.delete).toHaveBeenCalledWith({ name, path: '/', secure: true })
    }
  })

  it('leaves no note that the session ended, for someone who signed out themselves', async () => {
    jar.current = fakeCookieJar({ rv_ended: '1' })
    await expect(signOut()).rejects.toBeDefined()
    expect(jar.current.store.has('rv_ended')).toBe(false)
  })

  it('logs the sign-out without the token or the name', async () => {
    await signedIn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 200 })),
    )
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    await expect(signOut()).rejects.toBeDefined()
    expect(info).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(info.mock.calls)).not.toContain('"rt"')
    info.mockRestore()
  })

  it('still signs out when revocation fails', async () => {
    await signedIn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    )
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(signOut()).rejects.toMatchObject({
      digest: expect.stringContaining('NEXT_REDIRECT'),
    })
    expect(warn).toHaveBeenCalled()
    expect(jar.current.store.size).toBe(0)
  })

  it('tries revoking once more, and says so on the next page when both tries fail', async () => {
    await signedIn()
    const fetchMock = vi.fn(async () => new Response('', { status: 503 }))
    vi.stubGlobal('fetch', fetchMock)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await expect(signOut()).rejects.toMatchObject({
      digest: expect.stringContaining(';/?error=revoke_failed;'),
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('says nothing when the second try revokes the token', async () => {
    await signedIn()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response('', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(signOut()).rejects.toMatchObject({ digest: expect.stringContaining(';/;') })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('skips revocation when there is no session', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    await expect(signOut()).rejects.toMatchObject({
      digest: expect.stringContaining('NEXT_REDIRECT'),
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(info).not.toHaveBeenCalled()
    info.mockRestore()
  })
})

describe('signOut and recent posts', () => {
  it('forgets the posts this browser opened', async () => {
    jar.current = fakeCookieJar({ rv_recent: 'tag.abc' })
    await expect(signOut()).rejects.toBeDefined()
    expect(jar.current.delete).toHaveBeenCalledWith({
      name: 'rv_recent',
      path: '/',
      secure: true,
    })
  })
})
