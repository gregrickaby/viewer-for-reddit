import { timingSafeEqual } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'

import {
  ACCESS_COOKIE,
  cookieOptions,
  OAUTH_COOKIE,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE,
  sealAccess,
  sealRefresh,
  secondsUntil,
  unsealOAuthState,
  unsealRefresh,
} from '@/lib/auth/cookies'
import { exchangeCode, fetchIdentity } from '@/lib/auth/oauth'
import { env } from '@/lib/env'
import { logger } from '@/lib/logger'
import { forgetReader } from '@/lib/reddit/reader-cache'

type LandingError = 'denied' | 'state' | 'exchange'

/**
 * The error codes OAuth defines. Reddit's `error` parameter is logged only when it is one
 * of these.
 */
const KNOWN_OAUTH_ERRORS = new Set([
  'access_denied',
  'invalid_request',
  'invalid_scope',
  'server_error',
  'temporarily_unavailable',
  'unauthorized_client',
  'unsupported_response_type',
])

/** `next` is the page the failed attempt was to return to, kept for the next one. */
function toLanding(request: NextRequest, error: LandingError, next?: string) {
  const url = new URL('/', env.BASE_URL)
  url.searchParams.set('error', error)
  if (next && next !== '/home') url.searchParams.set('next', next)
  const response = NextResponse.redirect(url)
  response.cookies.delete({ name: OAUTH_COOKIE, path: '/api/auth' })
  return response
}

function sameState(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/** Completes the Reddit OAuth flow and establishes the session. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const saved = await unsealOAuthState(request.cookies.get(OAUTH_COOKIE)?.value)
  const declined = params.get('error')
  if (declined) {
    logger.warn('[auth] sign-in declined', {
      reason: 'denied',
      oauthError: KNOWN_OAUTH_ERRORS.has(declined) ? declined : 'other',
    })
    return toLanding(request, 'denied', saved?.next)
  }

  const code = params.get('code')
  const state = params.get('state')
  if (!code || !state || !saved || !sameState(state, saved.state)) {
    logger.warn('[auth] sign-in failed', { reason: 'state' })
    return toLanding(request, 'state', saved?.next)
  }

  const tokens = await exchangeCode(code)
  if (tokens.kind !== 'ok' || !tokens.refreshToken) {
    logger.warn('[auth] sign-in failed', {
      reason: 'exchange',
      result: tokens.kind === 'ok' ? 'no_refresh_token' : tokens.kind,
      status: tokens.kind === 'error' ? tokens.status : undefined,
    })
    return toLanding(request, 'exchange', saved.next)
  }

  const identity = await fetchIdentity(tokens.accessToken)
  if (!identity) {
    logger.warn('[auth] sign-in failed', { reason: 'identity' })
    return toLanding(request, 'exchange', saved.next)
  }

  // A sign-in starts from what Reddit says now, for this account and the one it replaces.
  forgetReader((await unsealRefresh(request.cookies.get(REFRESH_COOKIE)?.value))?.username)
  forgetReader(identity.name)

  const response = NextResponse.redirect(new URL(saved.next, env.BASE_URL))
  response.cookies.set(
    ACCESS_COOKIE,
    await sealAccess({ accessToken: tokens.accessToken, expiresAt: tokens.expiresAt }),
    cookieOptions(secondsUntil(tokens.expiresAt)),
  )
  response.cookies.set(
    REFRESH_COOKIE,
    await sealRefresh({
      v: 1,
      refreshToken: tokens.refreshToken,
      username: identity.name,
      scope: tokens.scope,
    }),
    cookieOptions(REFRESH_MAX_AGE),
  )
  response.cookies.delete({ name: OAUTH_COOKIE, path: '/api/auth' })
  logger.info('[auth] signed in')
  return response
}
