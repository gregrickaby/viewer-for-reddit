import 'server-only'

import { sealData, unsealData } from 'iron-session'
import * as z from 'zod'

import { env } from '@/lib/env'

/*
 * Session cookies. Access and refresh tokens live in separate
 * sealed cookies: Reddit's tokens are long, and one cookie holding both risks the
 * ~4 KB per-cookie limit. This module is shared by proxy.ts and the DAL, so it must
 * not import `next/headers`.
 */

/*
 * `__Host-` names can only be set by this host, so a sibling subdomain can't plant a session.
 * A browser ignores a `Set-Cookie` for them without `Secure` and `Path=/`, deletions included.
 */
export const ACCESS_COOKIE = '__Host-rv_at'
export const REFRESH_COOKIE = '__Host-rv_rt'
/** The session cookies' earlier names, cleared wherever a browser still sends one. */
export const OLD_SESSION_COOKIES = ['rv_at', 'rv_rt'] as const
export const OAUTH_COOKIE = 'rv_oauth'
/** Says only that a session ended behind the page, so the next page load can say so. */
export const ENDED_COOKIE = 'rv_ended'

export const REFRESH_MAX_AGE = 60 * 60 * 24 * 30
export const OAUTH_STATE_MAX_AGE = 60 * 10
/** Refresh proactively when the access token has less than this left. */
export const REFRESH_SKEW_MS = 5 * 60 * 1000

const AccessToken = z.object({
  accessToken: z.string().min(1),
  expiresAt: z.number().int().positive(),
})
const RefreshToken = z.object({
  v: z.literal(1),
  refreshToken: z.string().min(1),
  username: z.string().min(1),
  scope: z.string(),
})
const OAuthState = z.object({
  state: z.string().min(32),
  next: z.string(),
})

type AccessToken = z.infer<typeof AccessToken>
type RefreshToken = z.infer<typeof RefreshToken>
type OAuthState = z.infer<typeof OAuthState>

function seal(data: object, ttlSeconds: number): Promise<string> {
  return sealData(data, { password: env.SESSION_SECRET, ttl: ttlSeconds })
}

async function unseal<T extends z.ZodType>(
  schema: T,
  value: string | undefined,
): Promise<z.infer<T> | null> {
  if (!value) return null
  try {
    // An expired or tampered seal unseals to `{}`, which fails the schema.
    const parsed = schema.safeParse(await unsealData(value, { password: env.SESSION_SECRET }))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

/** Seconds until `expiresAt`, never less than one minute. */
export function secondsUntil(expiresAt: number, now = Date.now()): number {
  return Math.max(60, Math.floor((expiresAt - now) / 1000))
}

/** Encrypts the token for its cookie. The seal expires when the token does. */
export function sealAccess(token: AccessToken): Promise<string> {
  return seal(token, secondsUntil(token.expiresAt))
}

export function unsealAccess(value?: string): Promise<AccessToken | null> {
  return unseal(AccessToken, value)
}

export function sealRefresh(token: RefreshToken): Promise<string> {
  return seal(token, REFRESH_MAX_AGE)
}

export function unsealRefresh(value?: string): Promise<RefreshToken | null> {
  return unseal(RefreshToken, value)
}

export function sealOAuthState(state: OAuthState): Promise<string> {
  return seal(state, OAUTH_STATE_MAX_AGE)
}

export function unsealOAuthState(value?: string): Promise<OAuthState | null> {
  return unseal(OAuthState, value)
}

/** How every cookie of the sign-in is set: hidden from scripts, over HTTPS only, and `lax`. */
export function cookieOptions(maxAgeSeconds: number, path = '/') {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path,
    maxAge: maxAgeSeconds,
  } as const
}

/** What `cookies().delete` needs to remove a session cookie. */
export function sessionCookie(name: string) {
  return { name, path: '/', secure: true }
}

/** A `Set-Cookie` header that removes a cookie set with `Path=/`. */
export function expiredCookie(name: string): string {
  return `${name}=; Path=/; Max-Age=0; Secure`
}

/** Whether the access token is missing, expired, or about to expire. */
export function needsRefresh(token: AccessToken | null, now = Date.now()): boolean {
  return !token || token.expiresAt - now < REFRESH_SKEW_MS
}
