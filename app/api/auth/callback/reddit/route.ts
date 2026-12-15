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
} from '@/lib/auth/cookies'
import { exchangeCode, fetchIdentity } from '@/lib/auth/oauth'
import { logger } from '@/lib/logger'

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

function toLanding(request: NextRequest, error: LandingError) {
  const url = new URL('/', request.url)
  url.searchParams.set('error', error)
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
  const declined = params.get('error')
  if (declined) {
    logger.warn('[auth] sign-in declined', {
      reason: 'denied',
      oauthError: KNOWN_OAUTH_ERRORS.has(declined) ? declined : 'other',
    })
    return toLanding(request, 'denied')
  }

  const code = params.get('code')
  const state = params.get('state')
  const saved = await unsealOAuthState(request.cookies.get(OAUTH_COOKIE)?.value)
  if (!code || !state || !saved || !sameState(state, saved.state)) {
    logger.warn('[auth] sign-in failed', { reason: 'state' })
    return toLanding(request, 'state')
  }

  const tokens = await exchangeCode(code)
  if (tokens.kind !== 'ok' || !tokens.refreshToken) {
    logger.warn('[auth] sign-in failed', {
      reason: 'exchange',
      result: tokens.kind === 'ok' ? 'no_refresh_token' : tokens.kind,
      status: tokens.kind === 'error' ? tokens.status : undefined,
    })
    return toLanding(request, 'exchange')
  }

  const identity = await fetchIdentity(tokens.accessToken)
  if (!identity) {
    logger.warn('[auth] sign-in failed', { reason: 'identity' })
    return toLanding(request, 'exchange')
  }

  const response = NextResponse.redirect(new URL(saved.next, request.url))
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
