import 'server-only'

import * as z from 'zod'

import { env } from '@/lib/env'

/**
 * Every scope the app uses is requested at sign-in. A sign-in made before a scope was added
 * lacks it. Hide and Report (`report`) and picking flair (`flair`) then ask the reader to sign in
 * again. Comment authors' pictures (`privatemessages`) and sidebar widgets (`structuredstyles`)
 * are left out. Reddit requires `privatemessages` to read those pictures
 * (`lib/reddit/avatars.ts`); the app never reads or sends messages.
 */
export const SCOPES = [
  'identity',
  'read',
  'history',
  'mysubreddits',
  'subscribe',
  'vote',
  'submit',
  'edit',
  'save',
  'report',
  'structuredstyles',
  'privatemessages',
  'flair',
] as const

const TokenOk = z.object({
  access_token: z.string().min(1),
  token_type: z.literal('bearer'),
  expires_in: z.number().positive(),
  scope: z.string(),
  refresh_token: z.string().min(1).optional(),
})
/** Sign-in and token refresh wait on these, so a stalled Reddit must not hold them long. */
const OAUTH_TIMEOUT_MS = 5000

const TokenError = z.object({ error: z.string() })
const Identity = z.object({ name: z.string().min(1) })

interface TokenSet {
  accessToken: string
  expiresAt: number
  refreshToken?: string
  scope: string
}

type TokenResult =
  | ({ kind: 'ok' } & TokenSet)
  | { kind: 'invalid_grant' }
  | { kind: 'error'; status: number; error: string }

export function buildAuthorizeUrl(state: string): URL {
  const url = new URL('/api/v1/authorize', env.REDDIT_WWW_BASE)
  url.search = new URLSearchParams({
    client_id: env.REDDIT_CLIENT_ID,
    response_type: 'code',
    state,
    redirect_uri: env.REDDIT_REDIRECT_URI,
    duration: 'permanent',
    scope: SCOPES.join(' '),
  }).toString()
  return url
}

function basicAuth(): string {
  return `Basic ${Buffer.from(`${env.REDDIT_CLIENT_ID}:${env.REDDIT_CLIENT_SECRET}`).toString('base64')}`
}

async function postToken(body: Record<string, string>): Promise<TokenResult> {
  let response: Response
  try {
    response = await fetch(new URL('/api/v1/access_token', env.REDDIT_WWW_BASE), {
      method: 'POST',
      headers: {
        Authorization: basicAuth(),
        'User-Agent': env.USER_AGENT,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
    })
  } catch (cause) {
    return { kind: 'error', status: 0, error: cause instanceof Error ? cause.message : 'network' }
  }

  const json: unknown = await response.json().catch(() => null)

  // Reddit reports grant errors in the body, with HTTP 200 *or* 400.
  const failure = TokenError.safeParse(json)
  if (failure.success) {
    return failure.data.error === 'invalid_grant'
      ? { kind: 'invalid_grant' }
      : { kind: 'error', status: response.status, error: failure.data.error }
  }

  const ok = TokenOk.safeParse(json)
  if (!response.ok || !ok.success) {
    return { kind: 'error', status: response.status, error: 'unexpected_response' }
  }

  return {
    kind: 'ok',
    accessToken: ok.data.access_token,
    expiresAt: Date.now() + ok.data.expires_in * 1000,
    refreshToken: ok.data.refresh_token,
    scope: ok.data.scope,
  }
}

export function exchangeCode(code: string): Promise<TokenResult> {
  return postToken({
    grant_type: 'authorization_code',
    code,
    redirect_uri: env.REDDIT_REDIRECT_URI,
  })
}

export function refreshAccessToken(refreshToken: string): Promise<TokenResult> {
  return postToken({ grant_type: 'refresh_token', refresh_token: refreshToken })
}

/** A token for the app itself, with no reader behind it. */
export function fetchAppToken(): Promise<TokenResult> {
  return postToken({ grant_type: 'client_credentials' })
}

/** Best-effort: revoking a refresh token also invalidates its access tokens. */
export async function revokeToken(refreshToken: string): Promise<boolean> {
  try {
    const response = await fetch(new URL('/api/v1/revoke_token', env.REDDIT_WWW_BASE), {
      method: 'POST',
      headers: {
        Authorization: basicAuth(),
        'User-Agent': env.USER_AGENT,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ token: refreshToken, token_type_hint: 'refresh_token' }),
      cache: 'no-store',
      signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
    })
    return response.ok
  } catch {
    return false
  }
}

/** Whether Reddit turns this access token down. False when Reddit can't say. */
export async function isTokenRejected(accessToken: string): Promise<boolean> {
  try {
    const response = await fetch(new URL('/api/v1/me?raw_json=1', env.REDDIT_API_BASE), {
      headers: { Authorization: `Bearer ${accessToken}`, 'User-Agent': env.USER_AGENT },
      cache: 'no-store',
      signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
    })
    return response.status === 401
  } catch {
    return false
  }
}

/**
 * Username lookup for the OAuth callback, before any session cookie exists.
 * Everything else goes through the Data Access Layer.
 */
export async function fetchIdentity(accessToken: string): Promise<{ name: string } | null> {
  try {
    const response = await fetch(new URL('/api/v1/me?raw_json=1', env.REDDIT_API_BASE), {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'User-Agent': env.USER_AGENT,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
    })
    if (!response.ok) return null
    const parsed = Identity.safeParse(await response.json())
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}
