import { computeCacheBustingSearchParam } from 'next/dist/shared/lib/router/utils/cache-busting-search-param'
import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  sealAccess,
  sealRefresh,
  unsealAccess,
} from '@/lib/auth/cookies'
import { processMap } from '@/lib/reddit/process-map'
import { ownerKey, readThrough } from '@/lib/reddit/reader-cache'
import { recordSubscription, withRecentSubscriptions } from '@/lib/reddit/recent-subscriptions'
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

  it.each([false, true])(
    'sends a direct request for a shared post page to / (signed in: %s)',
    async (signedIn) => {
      const cookie = signedIn ? await cookieHeader({ access: 'fresh', refresh: true }) : ''
      const response = await proxy(request('/shared-post/abc123?next=/r/pics', cookie))
      expect(response.headers.get('location')).toBe(`${ORIGIN}/`)
    },
  )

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
    const sealed = new RegExp(`${ACCESS_COOKIE}=([^;]+)`).exec(forwarded)?.[1]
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

describe('proxy: a full post page asking the router for itself', () => {
  const post = '/r/aww/comments/abc/a_post'
  const tree = '%5B%22%22%5D'
  /** The `_rsc` value Next expects for a navigation with these headers. */
  const hashOf = (from?: string) => computeCacheBustingSearchParam(undefined, undefined, tree, from)

  async function navigate(path: string, rsc: string) {
    const cookie = await cookieHeader({ access: 'fresh', refresh: true })
    const url = `${path}${path.includes('?') ? '&' : '?'}_rsc=${rsc}`
    return proxy(
      request(url, cookie, 'GET', { rsc: '1', 'next-router-state-tree': tree, 'next-url': post }),
    )
  }

  // Dropping `Next-Url` alone makes Next redirect, and the router replays the redirect 20 times.
  it('drops Next-Url and rewrites to the hash of what is left, so Next has nothing to redirect', async () => {
    const response = await navigate(`${post}?sort=new`, await hashOf(post))
    const rewrite = new URL(response.headers.get('x-middleware-rewrite')!)
    expect(rewrite.pathname).toBe(post)
    expect(rewrite.searchParams.get('sort')).toBe('new')
    expect(rewrite.searchParams.get('_rsc')).toBe(await hashOf())
    expect(forwarded(response)).not.toContain('next-url')
    expect(response.headers.get('location')).toBeNull()
  })

  it('leaves a hash that does not match its headers for Next to turn down', async () => {
    const response = await navigate(post, 'wrong')
    expect(response.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it("keeps the router's query out of the address it hands on", async () => {
    const response = await navigate(`${post}?sort=new`, await hashOf(post))
    expect(response.headers.get('x-middleware-request-x-rv-path')).toBe(`${post}?sort=new`)
    const signedOut = await proxy(request('/r/pics?sort=top&_rsc=abc'))
    const location = new URL(signedOut.headers.get('location')!)
    expect(location.searchParams.get('next')).toBe('/r/pics?sort=top')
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
    // Its body would be held by the proxy, and cut off at 10 MB.
    '/api/upload',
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

describe('proxy: session cookies and ended sessions', () => {
  const DOCUMENT = { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
  const revoked = () => mockTokenResponse({ error: 'invalid_grant' }, 400)
  const stale = () => cookieHeader({ access: 'stale', refresh: true })
  const locationOf = (response: Response) => new URL(response.headers.get('location')!)

  it('keeps the page to return to when the grant was revoked, and does not repeat a form post', async () => {
    revoked()
    const response = await proxy(request('/r/pics?sort=top', await stale(), 'GET', DOCUMENT))
    expect(response.status).toBe(303)
    expect(locationOf(response).searchParams.get('next')).toBe('/r/pics?sort=top')
    const posted = await proxy(request('/settings', await stale(), 'POST'))
    expect(posted.status).toBe(303)
  })

  it('expires the session cookies in a way a browser accepts for `__Host-` names', async () => {
    revoked()
    const response = await proxy(request('/home', await stale(), 'GET', DOCUMENT))
    for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
      const cookie = response.headers.getSetCookie().find((set) => set.startsWith(`${name}=;`))
      expect(cookie).toContain('Secure')
      expect(cookie).toContain('Path=/')
    }
  })

  it.each(['/about', '/donate', '/no-such-page', '/signout'])(
    'shows %s to a reader whose access was revoked, without the session',
    async (path) => {
      revoked()
      const response = await proxy(request(path, await stale(), 'GET', DOCUMENT))
      expect(response.headers.get('location')).toBeNull()
      expect(response.headers.get('x-middleware-request-cookie')).toBe('')
      expect(response.headers.getSetCookie().join()).toContain(`${REFRESH_COOKIE}=;`)
    },
  )

  it('does not ask Reddit for a token on the way through the sign-in routes', async () => {
    const fetchMock = revoked()
    const response = await proxy(request('/api/auth/login?next=/saved', await stale()))
    expect(response.headers.get('location')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('clears the old cookie names', async () => {
    const response = await proxy(request('/about', 'rv_at=a; rv_rt=b'))
    expect(response.headers.getSetCookie()).toEqual([
      'rv_at=; Path=/; Max-Age=0; Secure',
      'rv_rt=; Path=/; Max-Age=0; Secure',
    ])
  })

  it('tells the page which address was asked for, whatever the client sent', async () => {
    const cookie = await cookieHeader({ access: 'fresh', refresh: true })
    const response = await proxy(
      request('/saved?t=week', cookie, 'GET', { 'x-rv-path': '/elsewhere' }),
    )
    expect(response.headers.get('x-middleware-request-x-rv-path')).toBe('/saved?t=week')
  })

  it.each(['denied', 'state', 'exchange'])(
    'shows a signed-in reader why signing in again failed (%s)',
    async (error) => {
      const cookie = await cookieHeader({ access: 'fresh', refresh: true })
      const response = await proxy(request(`/?error=${error}`, cookie))
      expect(response.headers.get('location')).toBeNull()
    },
  )

  it('logs why a refresh failed, without any token', async () => {
    mockTokenResponse({ message: 'down' }, 503)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await proxy(request('/home', await stale()))
    const logged = JSON.stringify(warn.mock.calls)
    expect(logged).toContain('token refresh failed')
    expect(logged).toContain('503')
    expect(logged).not.toContain('old-access')
    expect(logged).not.toContain('"rt"')
    warn.mockRestore()
  })

  it('keeps a response that sets session cookies out of every cache', async () => {
    mockTokenResponse({
      access_token: 'new',
      token_type: 'bearer',
      expires_in: 3600,
      scope: 'read',
    })
    const response = await proxy(request('/about', await stale()))
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })

  it('keeps a signed-in page out of every cache', async () => {
    const cookie = await cookieHeader({ access: 'fresh', refresh: true })
    const response = await proxy(request('/r/x/comments/id/a.css', cookie))
    expect(response.headers.get('cache-control')).toBe('private, no-store')
    expect((await proxy(request('/about'))).headers.get('cache-control')).toBeNull()
  })
})

describe('proxy: a refreshed token', () => {
  it('still lists what the reader just joined, and shows it to no other token', async () => {
    const owner = (token: string) => ownerKey('spez', token)!
    recordSubscription(owner('old-access'), 'movies', true)
    mockTokenResponse({
      access_token: 'new-access',
      token_type: 'bearer',
      expires_in: 3600,
      scope: 'read',
    })
    await proxy(request('/home', await cookieHeader({ access: 'stale', refresh: true })))
    const names = (token: string) =>
      withRecentSubscriptions(owner(token), []).map((entry) => entry.name)
    expect(names('new-access')).toEqual(['movies'])
    expect(names('unrelated')).toEqual([])
  })
})

describe('proxy: a session Reddit no longer refreshes', () => {
  it('drops what was remembered for that reader, and nobody else’s', async () => {
    for (const owner of ['spez\nhash', 'other\nhash']) {
      await readThrough(owner, 'me', async () => 1, { freshMs: 60_000 })
    }
    mockTokenResponse({ error: 'invalid_grant' })
    await proxy(request('/home', await cookieHeader({ access: 'stale', refresh: true })))
    expect([...processMap('reader-cache').keys()]).toEqual(['other\nhash\nme'])
  })
})

describe('proxy: card pictures', () => {
  it('lets a signed-out reader load one, with the security headers', async () => {
    const response = await proxy(request('/api/card/abc123?shape=wide'))
    expect(response.headers.get('location')).toBeNull()
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  })

  it('reads no session for one, so it stays the same for everyone', async () => {
    const fetchMock = mockTokenResponse({})
    const cookie = await cookieHeader({ access: 'stale', refresh: true })
    const response = await proxy(request('/api/card/abc123', cookie))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(response.headers.get('cache-control')).toBeNull()
    expect(response.headers.get('set-cookie')).toBeNull()
  })

  it.each(['/api/card', '/api/cards/abc', '/api/dev/capture'])(
    'still sends a signed-out reader of %s to sign in',
    async (path) => {
      const response = await proxy(request(path))
      expect(new URL(response.headers.get('location')!).pathname).toBe('/')
    },
  )
})
