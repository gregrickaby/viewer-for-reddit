import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { GET as callback } from '@/app/api/auth/callback/reddit/route'
import { GET as login } from '@/app/api/auth/login/route'
import { GET as signout } from '@/app/api/auth/signout/route'
import {
  ACCESS_COOKIE,
  OAUTH_COOKIE,
  REFRESH_COOKIE,
  sealAccess,
  sealOAuthState,
  sealRefresh,
  unsealAccess,
  unsealOAuthState,
  unsealRefresh,
} from '@/lib/auth/cookies'

const ORIGIN = 'https://localhost:3000'
const STATE = 's'.repeat(43)

const get = (path: string, cookie?: string) =>
  new NextRequest(new URL(path, ORIGIN), { headers: cookie ? { cookie } : {} })

const location = (response: Response) => new URL(response.headers.get('location')!)

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('GET /api/auth/login', () => {
  it('redirects to Reddit with a fresh state stored in a short-lived cookie', async () => {
    const response = await login(get('/api/auth/login?next=/saved'))
    const url = location(response)
    expect(url.origin + url.pathname).toBe('https://www.reddit.test/api/v1/authorize')

    const cookie = response.cookies.get(OAUTH_COOKIE)
    expect(cookie).toMatchObject({ path: '/api/auth', maxAge: 600, httpOnly: true, secure: true })
    const saved = await unsealOAuthState(cookie?.value)
    expect(saved).toEqual({ state: url.searchParams.get('state'), next: '/saved' })
  })

  it('sanitizes the post-login target', async () => {
    const response = await login(get('/api/auth/login?next=//evil.com'))
    expect((await unsealOAuthState(response.cookies.get(OAUTH_COOKIE)?.value))?.next).toBe('/home')
  })
})

describe('GET /api/auth/callback/reddit', () => {
  async function stateCookie(next = '/saved') {
    return `${OAUTH_COOKIE}=${await sealOAuthState({ state: STATE, next })}`
  }

  function mockReddit({ token = true, identity = true } = {}) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        if (String(url).endsWith('/api/v1/access_token')) {
          return Response.json(
            token
              ? {
                  access_token: 'at',
                  token_type: 'bearer',
                  expires_in: 86400,
                  scope: 'read',
                  refresh_token: 'rt',
                }
              : { error: 'invalid_grant' },
          )
        }
        return identity ? Response.json({ name: 'spez' }) : new Response('{}', { status: 500 })
      }),
    )
  }

  it('establishes the session and returns to `next`', async () => {
    mockReddit()
    const response = await callback(
      get(`/api/auth/callback/reddit?code=c&state=${STATE}`, await stateCookie()),
    )

    expect(location(response).pathname).toBe('/saved')
    expect((await unsealAccess(response.cookies.get(ACCESS_COOKIE)?.value))?.accessToken).toBe('at')
    expect(await unsealRefresh(response.cookies.get(REFRESH_COOKIE)?.value)).toEqual({
      v: 1,
      refreshToken: 'rt',
      username: 'spez',
      scope: 'read',
    })
    expect(response.cookies.get(OAUTH_COOKIE)?.value).toBe('')
  })

  it('reports a declined consent', async () => {
    const response = await callback(get('/api/auth/callback/reddit?error=access_denied'))
    expect(location(response).searchParams.get('error')).toBe('denied')
  })

  it.each([
    ['a missing code', `?state=${STATE}`],
    ['a missing state', '?code=c'],
    ['a mismatched state', `?code=c&state=${'x'.repeat(43)}`],
    ['a different-length state', '?code=c&state=short'],
  ])('rejects %s', async (_label, query) => {
    const response = await callback(get(`/api/auth/callback/reddit${query}`, await stateCookie()))
    expect(location(response).searchParams.get('error')).toBe('state')
  })

  it('rejects a callback with no state cookie', async () => {
    const response = await callback(get(`/api/auth/callback/reddit?code=c&state=${STATE}`))
    expect(location(response).searchParams.get('error')).toBe('state')
  })

  it('reports a failed code exchange', async () => {
    mockReddit({ token: false })
    const response = await callback(
      get(`/api/auth/callback/reddit?code=c&state=${STATE}`, await stateCookie()),
    )
    expect(location(response).searchParams.get('error')).toBe('exchange')
  })

  it('reports a failed identity lookup', async () => {
    mockReddit({ identity: false })
    const response = await callback(
      get(`/api/auth/callback/reddit?code=c&state=${STATE}`, await stateCookie()),
    )
    expect(location(response).searchParams.get('error')).toBe('exchange')
  })
})

describe('callback logging', () => {
  const SECRETS = ['secret-code-1', 'at-secret', 'rt-secret', 'spez-the-user', '/private-return']

  function logged() {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    return { info, warn }
  }

  const text = (spies: ReturnType<typeof logged>) =>
    JSON.stringify([...spies.info.mock.calls, ...spies.warn.mock.calls])

  function mockReddit(status = 200) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) => {
        if (String(url).endsWith('/api/v1/access_token')) {
          return status === 200
            ? Response.json({
                access_token: 'at-secret',
                token_type: 'bearer',
                expires_in: 86400,
                scope: 'read',
                refresh_token: 'rt-secret',
              })
            : new Response('{}', { status })
        }
        return Response.json({ name: 'spez-the-user' })
      }),
    )
  }

  const stateCookie = async () =>
    `${OAUTH_COOKIE}=${await sealOAuthState({ state: STATE, next: '/private-return' })}`

  afterEach(() => vi.restoreAllMocks())

  it('logs a sign-in without the code, tokens, name, or return path', async () => {
    const spies = logged()
    mockReddit()
    const response = await callback(
      get(`/api/auth/callback/reddit?code=secret-code-1&state=${STATE}`, await stateCookie()),
    )
    expect(location(response).pathname).toBe('/private-return')
    expect(spies.info).toHaveBeenCalledTimes(1)
    for (const secret of [...SECRETS, STATE]) expect(text(spies)).not.toContain(secret)
  })

  it('warns with a fixed reason and Reddit status when the exchange fails', async () => {
    const spies = logged()
    mockReddit(503)
    await callback(
      get(`/api/auth/callback/reddit?code=secret-code-1&state=${STATE}`, await stateCookie()),
    )
    expect(spies.warn).toHaveBeenCalledTimes(1)
    expect(text(spies)).toContain('exchange')
    expect(text(spies)).toContain('503')
    for (const secret of [...SECRETS, STATE]) expect(text(spies)).not.toContain(secret)
  })

  it('says whether the exchange was refused or came back without a refresh token', async () => {
    const answer = (body: unknown) =>
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json(body)),
      )
    const attempt = async () => {
      const spies = logged()
      await callback(
        get(`/api/auth/callback/reddit?code=secret-code-1&state=${STATE}`, await stateCookie()),
      )
      const entry = text(spies)
      vi.restoreAllMocks()
      return entry
    }

    answer({ error: 'invalid_grant' })
    expect(await attempt()).toContain('invalid_grant')

    answer({ access_token: 'at-secret', token_type: 'bearer', expires_in: 60, scope: 'read' })
    const noRefresh = await attempt()
    expect(noRefresh).toContain('no_refresh_token')
    expect(noRefresh).not.toContain('at-secret')
  })

  it('warns when the state does not match, without the values', async () => {
    const spies = logged()
    await callback(
      get(
        `/api/auth/callback/reddit?code=secret-code-1&state=${'x'.repeat(43)}`,
        await stateCookie(),
      ),
    )
    expect(text(spies)).toContain('state')
    expect(text(spies)).not.toContain('secret-code-1')
    expect(text(spies)).not.toContain('x'.repeat(43))
  })

  it("logs Reddit's error only when it is a known code", async () => {
    const known = logged()
    await callback(get('/api/auth/callback/reddit?error=access_denied'))
    expect(text(known)).toContain('access_denied')
    vi.restoreAllMocks()

    const unknown = logged()
    await callback(get('/api/auth/callback/reddit?error=%3Cscript%3Eevil'))
    expect(unknown.warn).toHaveBeenCalledTimes(1)
    expect(text(unknown)).not.toContain('evil')
  })
})

describe('GET /api/auth/signout', () => {
  it('clears the session and explains an expiry', async () => {
    const response = await signout(get('/api/auth/signout?reason=expired&next=/r/pics'))
    const url = location(response)
    expect(url.pathname).toBe('/')
    expect(url.searchParams.get('error')).toBe('session_expired')
    expect(url.searchParams.get('next')).toBe('/r/pics')
    expect(response.cookies.get(ACCESS_COOKIE)?.value).toBe('')
    expect(response.cookies.get(REFRESH_COOKIE)?.value).toBe('')
  })

  it('redirects plainly without a reason', async () => {
    const url = location(await signout(get('/api/auth/signout')))
    expect(url.search).toBe('')
  })
})

describe('GET /api/auth/signout with a session', () => {
  async function session() {
    const access = await sealAccess({ accessToken: 'at', expiresAt: Date.now() + 3_600_000 })
    const refresh = await sealRefresh({ v: 1, refreshToken: 'rt', username: 'u', scope: '' })
    return `${ACCESS_COOKIE}=${access}; ${REFRESH_COOKIE}=${refresh}`
  }
  const from = (site: string, cookie: string) =>
    new NextRequest(new URL('/api/auth/signout?reason=expired&next=/r/pics', ORIGIN), {
      headers: { cookie, 'sec-fetch-site': site },
    })

  it.each(['cross-site', 'same-site'])('asks first when the session works (%s)', async (site) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ name: 'u' })),
    )
    const response = await signout(from(site, await session()))
    expect(location(response).pathname).toBe('/signout')
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('asks first when Reddit cannot say whether the session works', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network')
      }),
    )
    const response = await signout(from('cross-site', await session()))
    expect(location(response).pathname).toBe('/signout')
  })

  it.each(['cross-site', 'same-origin'])(
    'clears a session Reddit rejects, so the app can send a reader there (%s)',
    async (site) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('', { status: 401 })),
      )
      const response = await signout(from(site, await session()))
      expect(location(response).searchParams.get('error')).toBe('session_expired')
      expect(location(response).searchParams.get('next')).toBe('/r/pics')
      expect(response.cookies.get(ACCESS_COOKIE)?.value).toBe('')
      expect(response.cookies.get(REFRESH_COOKIE)?.value).toBe('')
    },
  )

  it.each(['same-origin', 'none', ''])(
    'asks first for a %j request too, which a link in the site itself would be',
    async (site) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({ name: 'u' })),
      )
      const response = await signout(from(site, await session()))
      expect(location(response).pathname).toBe('/signout')
      expect(response.headers.getSetCookie()).toEqual([])
    },
  )

  it('clears without asking Reddit when there is no session', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const response = await signout(from('same-origin', ''))
    expect(location(response).pathname).toBe('/')
    expect(response.headers.getSetCookie().join()).toMatch(/__Host-rv_rt=;.*Secure/)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('signing in again after a failed attempt', () => {
  it('keeps the page to return to', async () => {
    const cookie = `${OAUTH_COOKIE}=${await sealOAuthState({ state: STATE, next: '/r/pics' })}`
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const response = await callback(get('/api/auth/callback/reddit?error=access_denied', cookie))
    expect(location(response).searchParams.get('next')).toBe('/r/pics')
    vi.restoreAllMocks()
  })
})

describe('redirects behind a tunnel, where the request has the address of the server', () => {
  const SERVER = 'http://origin.internal:3000'

  const behind = (path: string, cookie?: string) =>
    new NextRequest(new URL(path, SERVER), { headers: cookie ? { cookie } : {} })

  function mockReddit() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL) =>
        String(url).endsWith('/api/v1/access_token')
          ? Response.json({
              access_token: 'at',
              token_type: 'bearer',
              expires_in: 86400,
              scope: 'read',
              refresh_token: 'rt',
            })
          : Response.json({ name: 'u' }),
      ),
    )
  }

  /** Signs in from `/api/auth/login?next=`, then returns where the callback leads. */
  async function signIn(next: string) {
    mockReddit()
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const start = await login(behind(`/api/auth/login?next=${encodeURIComponent(next)}`))
    const state = location(start).searchParams.get('state')
    const cookie = `${OAUTH_COOKIE}=${start.cookies.get(OAUTH_COOKIE)?.value}`
    return location(
      await callback(behind(`/api/auth/callback/reddit?code=c&state=${state}`, cookie)),
    )
  }

  afterEach(() => vi.restoreAllMocks())

  it('returns to `next` on the public address after signing in', async () => {
    expect((await signIn('/r/pics?sort=top')).href).toBe(`${ORIGIN}/r/pics?sort=top`)
  })

  it('reports a failed sign-in on the public address', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const response = await callback(behind('/api/auth/callback/reddit?error=access_denied'))
    expect(location(response).href).toBe(`${ORIGIN}/?error=denied`)
  })

  it('signs out to the public address', async () => {
    const response = await signout(behind('/api/auth/signout'))
    expect(location(response).href).toBe(`${ORIGIN}/`)
  })

  it('keeps the reason and `next` on the public address', async () => {
    const response = await signout(behind('/api/auth/signout?reason=expired&next=/r/pics'))
    expect(location(response).href).toBe(`${ORIGIN}/?error=session_expired&next=%2Fr%2Fpics`)
  })

  it('asks before signing out on the public address', async () => {
    mockReddit()
    const access = await sealAccess({ accessToken: 'at', expiresAt: Date.now() + 3_600_000 })
    const refresh = await sealRefresh({ v: 1, refreshToken: 'rt', username: 'u', scope: '' })
    const cookie = `${ACCESS_COOKIE}=${access}; ${REFRESH_COOKIE}=${refresh}`
    const response = await signout(behind('/api/auth/signout', cookie))
    expect(location(response).href).toBe(`${ORIGIN}/signout`)
  })

  it.each(['//evil.example', 'https://evil.example'])(
    'never follows a `next` of %s off the site',
    async (next) => {
      expect((await signIn(next)).href).toBe(`${ORIGIN}/home`)

      const response = await signout(behind(`/api/auth/signout?next=${encodeURIComponent(next)}`))
      expect(location(response).href).toBe(`${ORIGIN}/?next=%2Fhome`)
    },
  )
})
