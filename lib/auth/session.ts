import 'server-only'

import { io } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'

import { RedditAuthError } from '@/lib/reddit/errors'

import { ACCESS_COOKIE, REFRESH_COOKIE, unsealAccess, unsealRefresh } from './cookies'
import { expiredSignOutUrl, rememberPath } from './ended'
import { inPlace } from './in-place'

export interface Auth {
  accessToken: string
  username: string
  /** The permissions the sign-in was granted. Left out, they are unknown and Reddit's own refusal is the check. */
  scopes?: readonly string[]
}

function scopesOf(scope: string): string[] {
  return scope.split(/\s+/).filter(Boolean)
}

/**
 * Thrown when the user is signed in but no usable access token reached this
 * request, which happens when the proxy's refresh failed transiently. It is
 * retryable, so error boundaries offer "Try again" rather than signing out.
 */
export class SessionUnavailableError extends Error {
  constructor() {
    super('Your Reddit session could not be refreshed. Please try again.')
    this.name = 'SessionUnavailableError'
  }
}

const readSession = cache(async () => {
  const jar = await cookies()
  // Unsealing checks the seal's TTL and we compare expiry against the clock. With Partial
  // Prefetching, cookies() alone doesn't exclude this from the per-session App Shell, so mark the
  // time read explicitly (bundled docs: 04-functions/io.md). Resolves immediately at request time.
  await io()
  const [access, refresh] = await Promise.all([
    unsealAccess(jar.get(ACCESS_COOKIE)?.value),
    unsealRefresh(jar.get(REFRESH_COOKIE)?.value),
  ])
  const usable = access !== null && access.expiresAt > Date.now()
  return { access: usable ? access : null, refresh }
})

/** The signed-in username without requiring a live access token. */
export async function getUsername(): Promise<string | null> {
  return (await readSession()).refresh?.username ?? null
}

/**
 * Returns the session. If there is no session at all, the request ends by
 * signing the user out, or with `RedditAuthError` for a request the page made by itself
 * (`runInPlace`). If the user is signed in but the token is unusable,
 * it throws a retryable error.
 */
export async function requireAuth(): Promise<Auth> {
  const { access, refresh } = await readSession()
  const path = await rememberPath()
  if (!refresh) {
    if (inPlace.getStore()) throw new RedditAuthError()
    redirect(expiredSignOutUrl(path))
  }
  if (!access) throw new SessionUnavailableError()
  return {
    accessToken: access.accessToken,
    username: refresh.username,
    scopes: scopesOf(refresh.scope),
  }
}
