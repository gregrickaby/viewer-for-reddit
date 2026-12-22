import { NextResponse, type NextRequest } from 'next/server'

import {
  ACCESS_COOKIE,
  ENDED_COOKIE,
  REFRESH_COOKIE,
  sessionCookie,
  unsealAccess,
  unsealRefresh,
} from '@/lib/auth/cookies'
import { safeNext } from '@/lib/auth/next-param'
import { isTokenRejected } from '@/lib/auth/oauth'
import { env } from '@/lib/env'
import { forgetReader } from '@/lib/reddit/reader-cache'

/**
 * Whether this request would end a session that may still work. Any link to this address can
 * send a signed-in browser here, so only a token Reddit rejects counts as dead. With no
 * session, Reddit isn't asked.
 */
async function hasLiveSession(request: NextRequest): Promise<boolean> {
  if (!(await unsealRefresh(request.cookies.get(REFRESH_COOKIE)?.value))) return false
  const access = await unsealAccess(request.cookies.get(ACCESS_COOKIE)?.value)
  return !access || !(await isTokenRejected(access.accessToken))
}

/**
 * Clears a dead session. Server Components can't delete cookies, so the DAL
 * redirects here when Reddit rejects a token. It does not
 * revoke: the token is already unusable. User-initiated sign-out is the
 * `signOut` Server Action; a live session sent here goes to `/signout`, which
 * asks before posting to it.
 */
export async function GET(request: NextRequest) {
  if (await hasLiveSession(request)) {
    return NextResponse.redirect(new URL('/signout', env.BASE_URL))
  }

  forgetReader((await unsealRefresh(request.cookies.get(REFRESH_COOKIE)?.value))?.username)

  const url = new URL('/', env.BASE_URL)
  if (request.nextUrl.searchParams.get('reason') === 'expired') {
    url.searchParams.set('error', 'session_expired')
  }
  const next = request.nextUrl.searchParams.get('next')
  if (next) url.searchParams.set('next', safeNext(next))

  const response = NextResponse.redirect(url)
  response.cookies.delete(sessionCookie(ACCESS_COOKIE))
  response.cookies.delete(sessionCookie(REFRESH_COOKIE))
  response.cookies.delete(ENDED_COOKIE)
  return response
}
