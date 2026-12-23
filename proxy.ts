import {
  NEXT_ROUTER_PREFETCH_HEADER,
  NEXT_ROUTER_SEGMENT_PREFETCH_HEADER,
  NEXT_ROUTER_STATE_TREE_HEADER,
  NEXT_RSC_UNION_QUERY,
  NEXT_URL,
  RSC_HEADER,
} from 'next/dist/client/components/app-router-headers'
import {
  computeCacheBustingSearchParam,
  computeLegacyCacheBustingSearchParam,
} from 'next/dist/shared/lib/router/utils/cache-busting-search-param'
import { NextResponse, type NextRequest } from 'next/server'

import {
  ACCESS_COOKIE,
  cookieOptions,
  ENDED_COOKIE,
  expiredCookie,
  needsRefresh,
  OLD_SESSION_COOKIES,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE,
  sealAccess,
  sealRefresh,
  secondsUntil,
  sessionCookie,
  unsealAccess,
  unsealRefresh,
} from '@/lib/auth/cookies'
import { PATH_HEADER, safeNext } from '@/lib/auth/next-param'
import { refreshAccessToken } from '@/lib/auth/oauth'
import { postIdOf } from '@/lib/back-label'
import { env } from '@/lib/env'
import { logger } from '@/lib/logger'
import { isThingId } from '@/lib/reddit/names'
import { forgetReader, ownerKey } from '@/lib/reddit/reader-cache'
import { carrySubscriptions } from '@/lib/reddit/recent-subscriptions'
import { securityHeaders } from '@/lib/security/headers'
import { isPrivatePath, PUBLIC_PAGES } from '@/lib/site'

const PUBLIC_PATHS = new Set<string>([...PUBLIC_PAGES, '/manifest.webmanifest', '/api/health'])

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname) || pathname.startsWith('/api/auth/')
}

/** Why signing in failed, shown on the landing page even to a reader who is signed in. */
const SIGN_IN_ERRORS = new Set(['denied', 'state', 'exchange'])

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
 * 3. Keeps a full post page in place when its own links change it (see `stayOnPost`).
 *
 * It sees the request as the browser sent it, the router's headers and `_rsc` included
 * (`skipProxyUrlNormalize`), so it builds redirects on `request.url` and keeps `_rsc` out of
 * the addresses it hands on.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  // Only the rewrite below shows these pages.
  if (pathname.startsWith('/shared-post/')) {
    return finish(request, NextResponse.redirect(new URL('/', request.url)), false)
  }
  // Card pictures are the same for everyone, so no session is read or refreshed for them.
  if (pathname.startsWith('/api/card/')) return withSecurityHeaders(NextResponse.next())
  const search = pageSearch(request)
  const refresh = await unsealRefresh(request.cookies.get(REFRESH_COOKIE)?.value)
  const access = await unsealAccess(request.cookies.get(ACCESS_COOKIE)?.value)
  const outgoing: OutgoingCookie[] = []
  // Over whatever the client sent.
  request.headers.set(PATH_HEADER, `${pathname}${search}`)

  // The sign-in routes set and clear the session themselves.
  if (refresh && !pathname.startsWith('/api/auth/') && needsRefresh(access)) {
    const result = await refreshAccessToken(refresh.refreshToken)

    if (result.kind === 'invalid_grant') {
      forgetReader(refresh.username)
      const isAction = request.method === 'POST' && request.headers.has('next-action')
      // A page anyone may read is shown, without the session.
      const isOpen = pathname !== '/' && (isPublicPath(pathname) || !isPrivatePath(pathname))
      if (isAction || isOpen) return withoutSession(request)
      const url = new URL('/', request.url)
      url.searchParams.set('error', 'session_expired')
      if (request.method === 'GET' && isPrivatePath(pathname)) {
        url.searchParams.set('next', `${pathname}${search}`)
      }
      // 303, so a form post is not sent again to the landing page.
      const response = NextResponse.redirect(url, 303)
      response.cookies.delete(sessionCookie(ACCESS_COOKIE))
      response.cookies.delete(sessionCookie(REFRESH_COOKIE))
      // After `cookies.delete`, which would drop a header added by hand. A page load shows
      // the message now. Anything else, such as a prefetch, leaves a note for the next one.
      if (!isPageLoad(request)) markEnded(response)
      else if (request.cookies.has(ENDED_COOKIE)) clearEnded(response)
      return finish(request, response, true)
    }

    if (result.kind === 'error') {
      // `error` is Reddit's code or the fetch failure's message, never a token.
      logger.warn('[auth] token refresh failed', { status: result.status, error: result.error })
    }

    if (result.kind === 'ok') {
      // Reddit's list can still trail a join, which the new token must go on showing.
      if (access) {
        const { username } = refresh
        carrySubscriptions(
          ownerKey(username, access.accessToken)!,
          ownerKey(username, result.accessToken)!,
        )
      }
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
  const sharedPost = !signedIn && pathname === '/' ? postToSignInFor(request) : null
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
  } else if (
    signedIn &&
    pathname === '/' &&
    !SIGN_IN_ERRORS.has(request.nextUrl.searchParams.get('error') ?? '')
  ) {
    response = NextResponse.redirect(new URL('/home', request.url))
  } else if (sharedPost) {
    // The address stays. The page there is the sign-in screen with the post's card.
    const url = new URL(request.url)
    url.pathname = `/shared-post/${sharedPost}`
    response = NextResponse.rewrite(url, { request: { headers: request.headers } })
  } else if (isSamePost(request)) {
    response = await stayOnPost(request)
  } else {
    response = NextResponse.next({ request: { headers: request.headers } })
  }

  for (const cookie of outgoing) {
    response.cookies.set(cookie.name, cookie.value, cookieOptions(cookie.maxAge))
  }
  // Signed in again. After `cookies.set`, which would drop a header added by hand.
  if (signedIn && request.cookies.has(ENDED_COOKIE)) clearEnded(response)
  return finish(request, response, outgoing.length > 0 || (signedIn && isPrivatePath(pathname)))
}

/** The id of the post that signing in leads to, or null when it leads elsewhere. */
function postToSignInFor(request: NextRequest): string | null {
  const next = safeNext(request.nextUrl.searchParams.get('next'))
  const id = postIdOf(new URL(next, request.url).pathname)
  return id !== null && isThingId(id) ? id : null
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
    response.headers.append('set-cookie', expiredCookie(name))
  }
  markEnded(response)
  return finish(request, response, true)
}

/**
 * What every response gets: the security headers, `no-store` when it is one reader's own
 * (`personal`), and the end of any session cookie under its old name. Call it after the last
 * `response.cookies` change, which would drop a header added by hand.
 */
function finish(request: NextRequest, response: NextResponse, personal: boolean): NextResponse {
  for (const name of OLD_SESSION_COOKIES) {
    if (request.cookies.has(name)) response.headers.append('set-cookie', expiredCookie(name))
  }
  if (personal) response.headers.set('Cache-Control', 'private, no-store')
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
  response.headers.append('set-cookie', expiredCookie(ENDED_COOKIE))
}

/** The query of the address the reader is at: the router's own `_rsc` is not part of it. */
function pageSearch(request: NextRequest): string {
  const { search, searchParams } = request.nextUrl
  if (!searchParams.has(NEXT_RSC_UNION_QUERY)) return search
  const params = new URLSearchParams(searchParams)
  params.delete(NEXT_RSC_UNION_QUERY)
  return params.size > 0 ? `?${params}` : ''
}

/** The `_rsc` value the router puts on a request with these headers, and Next checks. */
function routerHash(headers: Headers, hash = computeCacheBustingSearchParam) {
  return hash(
    // Next types this one as the values its router sends.
    (headers.get(NEXT_ROUTER_PREFETCH_HEADER) ?? undefined) as Parameters<typeof hash>[0],
    headers.get(NEXT_ROUTER_SEGMENT_PREFETCH_HEADER) ?? undefined,
    headers.get(NEXT_ROUTER_STATE_TREE_HEADER) ?? undefined,
    headers.get(NEXT_URL) ?? undefined,
  )
}

/**
 * Drops `Next-Url`, so the post renders in place instead of opening over itself in the `@post`
 * slot. Next checks the router's `_rsc` against its headers and redirects a mismatch, which the
 * router replays 20 times, so a request whose `_rsc` was right is rewritten to the value for the
 * headers that are left. A wrong one stays wrong, for Next to turn down.
 */
async function stayOnPost(request: NextRequest): Promise<NextResponse> {
  const sent = request.nextUrl.searchParams.get(NEXT_RSC_UNION_QUERY)
  const matched =
    request.headers.has(RSC_HEADER) &&
    sent !== null &&
    (sent === (await routerHash(request.headers)) ||
      // What a browser without `crypto.subtle` sends: a page served over plain HTTP.
      sent ===
        (await routerHash(request.headers, async (...parts) =>
          computeLegacyCacheBustingSearchParam(...parts),
        )))
  request.headers.delete(NEXT_URL)
  const forwarded = { request: { headers: request.headers } }
  if (!matched) return NextResponse.next(forwarded)
  const url = new URL(request.url)
  url.searchParams.set(NEXT_RSC_UNION_QUERY, await routerHash(request.headers))
  return NextResponse.rewrite(url, forwarded)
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
    // Everything except build assets, `/icons/*`, the service worker, static files at the root, and
    // the upload route: the proxy buffers a request's body, and cuts it off at 10 MB.
    '/((?!api/upload$|_next/static|_next/image|icons/|sw\\.js$|[^/]+\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)',
  ],
}
