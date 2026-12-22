import { NextResponse, type NextRequest } from 'next/server'

import {
  ACCESS_COOKIE,
  cookieOptions,
  ENDED_COOKIE,
  needsRefresh,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE,
  sealAccess,
  sealRefresh,
  secondsUntil,
  unsealAccess,
  unsealRefresh,
} from '@/lib/auth/cookies'
import { refreshAccessToken } from '@/lib/auth/oauth'
import { postIdOf } from '@/lib/back-label'
import { env } from '@/lib/env'
import { securityHeaders } from '@/lib/security/headers'
import { isPrivatePath, PUBLIC_PAGES } from '@/lib/site'

const PUBLIC_PATHS = new Set<string>([...PUBLIC_PAGES, '/manifest.webmanifest', '/api/health'])

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname) || pathname.startsWith('/api/auth/')
}

interface OutgoingCookie {
  name: string
  value: string
  maxAge: number
}

/**
 * Runs before every page, Server Action, and Route Handler:
 * 1. Proactively refreshes the Reddit access token and hands the fresh token to
 *    the rest of *this* request (request cookies) and to the browser (response).
 * 2. Optimistic auth gating. The DAL's `requireAuth()` is the real boundary.
 * 3. Keeps a full post page in place when its own links change it (see `isSamePost`).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const refresh = await unsealRefresh(request.cookies.get(REFRESH_COOKIE)?.value)
  const access = await unsealAccess(request.cookies.get(ACCESS_COOKIE)?.value)
  const outgoing: OutgoingCookie[] = []

  if (refresh && needsRefresh(access)) {
    const result = await refreshAccessToken(refresh.refreshToken)

    if (result.kind === 'invalid_grant') {
      if (request.method === 'POST' && request.headers.has('next-action')) {
        return withoutSession(request)
      }
      const url = new URL('/', request.url)
      url.searchParams.set('error', 'session_expired')
      const response = NextResponse.redirect(url)
      response.cookies.delete(ACCESS_COOKIE)
      response.cookies.delete(REFRESH_COOKIE)
      // After `cookies.delete`, which would drop a header added by hand. A page load shows
      // the message now. Anything else, such as a prefetch, leaves a note for the next one.
      if (!isPageLoad(request)) markEnded(response)
      else if (request.cookies.has(ENDED_COOKIE)) clearEnded(response)
      return withSecurityHeaders(response)
    }

    if (result.kind === 'ok') {
      const sealedAccess = await sealAccess({
        accessToken: result.accessToken,
        expiresAt: result.expiresAt,
      })
      const sealedRefresh = await sealRefresh({
        ...refresh,
        refreshToken: result.refreshToken ?? refresh.refreshToken,
      })
      // `RequestCookies.set` rewrites the request's Cookie header, which
      // NextResponse.next({ request: { headers } }) forwards downstream.
      request.cookies.set(ACCESS_COOKIE, sealedAccess)
      request.cookies.set(REFRESH_COOKIE, sealedRefresh)
      outgoing.push(
        { name: ACCESS_COOKIE, value: sealedAccess, maxAge: secondsUntil(result.expiresAt) },
        { name: REFRESH_COOKIE, value: sealedRefresh, maxAge: REFRESH_MAX_AGE },
      )
    }
    // A transient failure falls through: the DAL and error boundaries handle an
    // expired token if the current one is no longer usable.
  }

  const signedIn = refresh !== null
  let response: NextResponse

  // Only signed-in routes send a signed-out reader to sign in. An address the site
  // doesn't have falls through to the 404 page, which anyone can see.
  if (!signedIn && !isPublicPath(pathname) && isPrivatePath(pathname) && request.method === 'GET') {
    const url = new URL('/', request.url)
    url.searchParams.set('next', `${pathname}${search}`)
    const ended = request.cookies.has(ENDED_COOKIE)
    if (ended) url.searchParams.set('error', 'session_expired')
    response = NextResponse.redirect(url)
    // Only a page load shows the reader the message. A prefetch leaves the note for one.
    if (ended && isPageLoad(request)) clearEnded(response)
  } else if (signedIn && pathname === '/') {
    response = NextResponse.redirect(new URL('/home', request.url))
  } else {
    if (isSamePost(request)) request.headers.delete('next-url')
    response = NextResponse.next({ request: { headers: request.headers } })
  }

  for (const cookie of outgoing) {
    response.cookies.set(cookie.name, cookie.value, cookieOptions(cookie.maxAge))
  }
  // Signed in again. After `cookies.set`, which would drop a header added by hand.
  if (signedIn && request.cookies.has(ENDED_COOKIE)) clearEnded(response)
  return withSecurityHeaders(response)
}

/**
 * A Server Action whose refresh token Reddit rejected runs with no session, and decides what
 * that means: a request the page makes by itself keeps the page, a button signs out. Both
 * cookies go with a plain header. `response.cookies` would tell Next, which would render the
 * page again with no session and sign the reader out anyway.
 */
function withoutSession(request: NextRequest): NextResponse {
  request.cookies.delete(ACCESS_COOKIE)
  request.cookies.delete(REFRESH_COOKIE)
  const response = NextResponse.next({ request: { headers: request.headers } })
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE]) {
    response.headers.append('set-cookie', `${name}=; Path=/; Max-Age=0; Secure`)
  }
  markEnded(response)
  return withSecurityHeaders(response)
}

/** Whether the browser is loading a page, rather than a script asking for one. */
function isPageLoad(request: NextRequest): boolean {
  return request.headers.get('accept')?.includes('text/html') ?? false
}

/** A plain header, so Next doesn't render the page again for it. */
function markEnded(response: NextResponse) {
  response.headers.append(
    'set-cookie',
    `${ENDED_COOKIE}=1; Path=/; Max-Age=86400; HttpOnly; Secure; SameSite=Lax`,
  )
}

/** A plain header, so Next doesn't render the page again for it. */
function clearEnded(response: NextResponse) {
  response.headers.append('set-cookie', `${ENDED_COOKIE}=; Path=/; Max-Age=0; Secure`)
}

/**
 * Whether a client navigation goes from a full post page to the same post (a comment
 * sort, more replies). `Next-Url` is the page the reader is on; without it, Next
 * renders the page in place instead of opening the post over itself in the `@post`
 * slot. Inside a post opened over a feed, `Next-Url` names the feed, so those links
 * still update the post over it.
 */
function isSamePost(request: NextRequest): boolean {
  const from = request.headers.get('next-url')
  if (!from) return false
  const id = postIdOf(request.nextUrl.pathname)
  return id !== null && postIdOf(from) === id
}

function withSecurityHeaders(response: NextResponse): NextResponse {
  const headers = securityHeaders({
    dev: process.env.NODE_ENV === 'development',
    https: env.BASE_URL.startsWith('https:'),
  })
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value)
  return response
}

export const config = {
  matcher: [
    // Everything except build assets, `/icons/*`, the service worker, and static files at the root.
    '/((?!_next/static|_next/image|icons/|sw\\.js$|[^/]+\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)',
  ],
}
