import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  sealAccess,
  sealRefresh,
  unsealAccess,
} from '@/lib/auth/cookies'
import { config, proxy } from '@/proxy'

const ORIGIN = 'https://localhost:3000'

async function cookieHeader({
  access,
  refresh,
}: {
  access?: 'fresh' | 'stale'
  refresh?: boolean
}) {
  const parts: string[] = []
  if (access) {
    const expiresAt = Date.now() + (access === 'fresh' ? 3_600_000 : 60_000)
    parts.push(`${ACCESS_COOKIE}=${await sealAccess({ accessToken: 'old-access', expiresAt })}`)
  }
  if (refresh) {
    parts.push(
      `${REFRESH_COOKIE}=${await sealRefresh({ v: 1, refreshToken: 'rt', username: 'spez', scope: 'read' })}`,
    )
  }
  return parts.join('; ')
}

function request(path: string, cookie = '', method = 'GET', extra: Record<string, string> = {}) {
  return new NextRequest(new URL(path, ORIGIN), {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...extra },
  })
}

/** The request headers the proxy hands on to the page, by name. */
function forwarded(response: Response): string[] {
  return (response.headers.get('x-middleware-override-headers') ?? '').split(',')
}

function mockTokenResponse(body: unknown, status = 200) {
  const fn = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('proxy: auth gating', () => {
  it('redirects signed-out GETs of protected pages to the landing page with next', async () => {
    const response = await proxy(request('/r/nextjs?sort=top'))
    expect(response.status).toBe(307)
    const location = new URL(response.headers.get('location')!)
    expect(location.pathname).toBe('/')
    expect(location.searchParams.get('next')).toBe('/r/nextjs?sort=top')
  })

  it('shows signed-out visitors the 404 page for an address the site does not have', async () => {
    for (const path of ['/404', '/no-such-page', '/homes', '/about/team']) {
      const response = await proxy(request(path))
      expect(response.headers.get('location')).toBeNull()
    }
  })

  it('still sends signed-out readers of every signed-in route to sign in', async () => {
    for (const path of ['/home', '/r/pics', '/user/spez', '/m/me/feed', '/saved', '/settings']) {
      const response = await proxy(request(path))
      expect(new URL(response.headers.get('location')!).pathname).toBe('/')
    }
  })

  it('lets signed-out visitors reach public paths', async () => {
    for (const path of [
      '/',
      '/about',
      '/donate',
      '/manifest.webmanifest',
      '/api/health',
      '/api/auth/login',
      '/api/auth/callback/reddit?code=x',
    ]) {
      const response = await proxy(request(path))
      expect(response.headers.get('location')).toBeNull()
    }
  })

  it('passes signed-out non-GET requests through for the action to reject', async () => {
    const response = await proxy(request('/home', '', 'POST'))
    expect(response.headers.get('location')).toBeNull()
  })

  it('redirects signed-in visitors from / to /home', async () => {
    const response = await proxy(
      request('/', await cookieHeader({ access: 'fresh', refresh: true })),
    )
    expect(new URL(response.headers.get('location')!).pathname).toBe('/home')
  })

  it('passes signed-in requests with a fresh token through without refreshing', async () => {
    const fetchMock = mockTokenResponse({})
    const response = await proxy(
      request('/home', await cookieHeader({ access: 'fresh', refresh: true })),
    )
    expect(response.headers.get('location')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('proxy: security headers', () => {
  function expectHeaders(response: Response) {
    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  }

  it('sets them on a page', async () => {
    expectHeaders(await proxy(request('/about')))
  })

  it('sets them on a redirect', async () => {
    const response = await proxy(request('/r/nextjs'))
    expect(response.status).toBe(307)
    expectHeaders(response)
  })

  it('sets them on the redirect for an expired session', async () => {
    mockTokenResponse({ error: 'invalid_grant' }, 400)
    const response = await proxy(
      request('/home', await cookieHeader({ access: 'stale', refresh: true })),
    )
    expect(new URL(response.headers.get('location')!).searchParams.get('error')).toBe(
      'session_expired',
    )
    expectHeaders(response)
  })
})

describe('proxy: token refresh', () => {
  it('refreshes a stale token and forwards it to this request and the browser', async () => {
    mockTokenResponse({
      access_token: 'new-access',
      token_type: 'bearer',
      expires_in: 86400,
      scope: 'read',
    })
    const response = await proxy(
      request('/home', await cookieHeader({ access: 'stale', refresh: true })),
    )

    expect(response.headers.get('location')).toBeNull()

    // Browser gets the new cookie…
    const setAccess = response.cookies.get(ACCESS_COOKIE)
    expect((await unsealAccess(setAccess?.value))?.accessToken).toBe('new-access')
    expect(setAccess).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' })
    expect(response.cookies.get(REFRESH_COOKIE)?.value).toBeTruthy()

    // …and downstream code sees it on the same request via the override headers.
    expect(response.headers.get('x-middleware-override-headers')).toContain('cookie')
    const forwarded = response.headers.get('x-middleware-request-cookie') ?? ''
    const sealed = /rv_at=([^;]+)/.exec(forwarded)?.[1]
    expect((await unsealAccess(sealed))?.accessToken).toBe('new-access')
  })

  it('refreshes when the access cookie is missing entirely', async () => {
    const fetchMock = mockTokenResponse({
      access_token: 'new',
      token_type: 'bearer',
      expires_in: 3600,
      scope: 'read',
    })
    await proxy(request('/saved', await cookieHeader({ refresh: true })))
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('clears the session and redirects when the grant was revoked', async () => {
    mockTokenResponse({ error: 'invalid_grant' })
    const response = await proxy(
      request('/home', await cookieHeader({ access: 'stale', refresh: true })),
    )
    const location = new URL(response.headers.get('location')!)
    expect(location.pathname).toBe('/')
    expect(location.searchParams.get('error')).toBe('session_expired')
    expect(response.cookies.get(ACCESS_COOKIE)?.value).toBe('')
    expect(response.cookies.get(REFRESH_COOKIE)?.value).toBe('')
  })

  it('lets a background action through without a session when the grant was revoked', async () => {
    mockTokenResponse({ error: 'invalid_grant' })
    const cookie = await cookieHeader({ access: 'stale', refresh: true })
    const response = await proxy(
      request('/home', `${cookie}; theme=dark`, 'POST', { 'next-action': 'abc' }),
    )

    expect(response.headers.get('location')).toBeNull()
    // Neither token goes on to the action.
    expect(response.headers.get('x-middleware-request-cookie')).toBe('theme=dark')
    const set = response.headers.getSetCookie().join('\n')
    expect(set).toContain(`${ACCESS_COOKIE}=;`)
    expect(set).toContain(`${REFRESH_COOKIE}=;`)
    // Next renders the page again for a cookie it is told of, which would sign the reader out.
    expect(response.headers.get('x-middleware-set-cookie')).toBeNull()
  })

  it('falls through on a transient refresh failure', async () => {
    mockTokenResponse({ message: 'down' }, 503)
    const response = await proxy(
      request('/home', await cookieHeader({ access: 'stale', refresh: true })),
    )
    expect(response.headers.get('location')).toBeNull()
    expect(response.cookies.get(ACCESS_COOKIE)).toBeUndefined()
  })
})

describe('proxy: posts opened over the page', () => {
  const post = '/r/aww/comments/abc/a_post'

  async function navigate(path: string, from: string) {
    const cookie = await cookieHeader({ access: 'fresh', refresh: true })
    return proxy(request(path, cookie, 'GET', { 'next-url': from }))
  }

  it('lets a post opened from a feed open over it', async () => {
    expect(forwarded(await navigate(post, '/home'))).toContain('next-url')
  })

  it('lets a post opened from another post open over it', async () => {
    expect(forwarded(await navigate(post, '/r/aww/comments/xyz/other'))).toContain('next-url')
  })

  it('keeps a full post page in place when one of its own links (a sort, more replies) changes it', async () => {
    const response = await navigate(`${post}?sort=new`, post)
    expect(forwarded(response)).not.toContain('next-url')
    expect(forwarded(response)).toContain('cookie')
  })
})

describe('proxy matcher', () => {
  const [pattern] = config.matcher
  const matches = (path: string) => new RegExp(`^${pattern}$`).test(path)

  it.each([
    '/r/pics/comments/e2e0/slug.png',
    '/user/spez.txt',
    '/r/pics/sitemap.xml',
    '/r/pics/a.svg',
    '/r/pics/sw.js',
    '/home',
    '/r/pics',
  ])('runs on %s', (path) => {
    expect(matches(path)).toBe(true)
  })

  it.each([
    '/favicon.ico',
    '/icon.png',
    '/apple-icon.png',
    '/social-share.png',
    '/robots.txt',
    '/sitemap.xml',
    '/icons/icon-192.png',
    '/sw.js',
    '/_next/static/chunks/a.js',
    '/_next/image',
  ])('skips %s', (path) => {
    expect(matches(path)).toBe(false)
  })
})

describe('proxy: telling a reader their session ended, after it ended behind the page', () => {
  const DOCUMENT = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
  const CLEARED = 'rv_ended=; Path=/; Max-Age=0; Secure'
  const errorOf = (response: Response) =>
    new URL(response.headers.get('location')!).searchParams.get('error')

  it('leaves a marker with nothing about the reader in it', async () => {
    mockTokenResponse({ error: 'invalid_grant' }, 400)
    const response = await proxy(
      request('/home', await cookieHeader({ refresh: true }), 'POST', { 'next-action': 'abc' }),
    )
    expect(response.headers.getSetCookie()).toContain(
      'rv_ended=1; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax',
    )
  })

  it('says so on the next page load, once', async () => {
    const response = await proxy(request('/saved', 'rv_ended=1', 'GET', DOCUMENT))
    expect(errorOf(response)).toBe('session_expired')
    expect(new URL(response.headers.get('location')!).searchParams.get('next')).toBe('/saved')
    expect(response.headers.getSetCookie()).toContain(CLEARED)
    // The page it lands on is public, so there is nowhere further to go.
    const landed = await proxy(request('/?error=session_expired', '', 'GET', DOCUMENT))
    expect(landed.headers.get('location')).toBeNull()
  })

  it('keeps the marker through a request that is not a page load', async () => {
    const response = await proxy(request('/saved', 'rv_ended=1', 'GET', { accept: '*/*' }))
    expect(errorOf(response)).toBe('session_expired')
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('says nothing to someone who has no marker', async () => {
    const response = await proxy(request('/saved', '', 'GET', DOCUMENT))
    expect(errorOf(response)).toBeNull()
  })

  it('drops the marker once the reader is signed in again', async () => {
    const cookie = await cookieHeader({ access: 'fresh', refresh: true })
    const response = await proxy(request('/home', `${cookie}; rv_ended=1`, 'GET', DOCUMENT))
    expect(response.headers.getSetCookie()).toContain(CLEARED)
  })
})

describe('proxy: a rejected token met by a request behind the page', () => {
  const DOCUMENT = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
  const MARKER = 'rv_ended=1; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax'

  async function rejected(headers: Record<string, string>, note = '') {
    mockTokenResponse({ error: 'invalid_grant' }, 400)
    const cookie = await cookieHeader({ access: 'stale', refresh: true })
    return proxy(request('/saved', `${cookie}${note}`, 'GET', headers))
  }

  it('leaves the marker for the next page load when a prefetch meets it', async () => {
    const response = await rejected({ accept: '*/*' })
    const set = response.headers.getSetCookie()
    expect(set).toContain(MARKER)
    expect(set.some((cookie) => cookie.startsWith(`${REFRESH_COOKIE}=;`))).toBe(true)
  })

  it('leaves no marker on a page load, which shows the message itself', async () => {
    const response = await rejected(DOCUMENT)
    expect(response.headers.getSetCookie()).not.toContain(MARKER)
    expect(response.headers.get('location')).toContain('error=session_expired')
  })

  it('clears an earlier marker on that page load, so it is not said twice', async () => {
    const response = await rejected(DOCUMENT, '; rv_ended=1')
    expect(response.headers.getSetCookie()).toContain('rv_ended=; Path=/; Max-Age=0; Secure')
  })
})
