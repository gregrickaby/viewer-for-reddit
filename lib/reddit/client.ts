import 'server-only'

import * as z from 'zod'

import { env } from '@/lib/env'

import {
  RedditApiError,
  RedditAuthError,
  RedditError,
  RedditForbiddenError,
  RedditNotFoundError,
  RedditRateLimitError,
  RedditTimeoutError,
  redactEndpoint,
  type ForbiddenReason,
} from './errors'
import {
  countRequest,
  readerOf,
  recordRateLimit,
  recordRefusal,
  secondsUntilAllowed,
} from './rate-limit'
import { forgetReader } from './reader-cache'

type QueryValue = string | number | boolean | undefined | null

interface RedditRequest {
  token: string
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  query?: Record<string, QueryValue>
  form?: Record<string, QueryValue>
  /** A JSON body, for the few endpoints that take one instead of a form. */
  json?: unknown
  signal?: AbortSignal
}

const REQUEST_TIMEOUT_MS = 10_000

const ForbiddenBody = z.object({ reason: z.string().optional() }).loose()

const BannedBody = z.object({ reason: z.literal('banned') }).loose()

/** Far more than Reddit's JSON error body, and far less than an HTML error page. */
const NOT_FOUND_BODY_LIMIT = 4096

/** The JSON error body of Reddit's REST-style endpoints (multis, subscribe, …). */
const ErrorBody = z
  .object({ reason: z.string().optional(), explanation: z.string().optional() })
  .loose()

const FORBIDDEN_REASONS: Record<string, ForbiddenReason> = {
  private: 'private',
  quarantined: 'quarantined',
  banned: 'banned',
  gold_only: 'gold_only',
}

function toSearchParams(values: Record<string, QueryValue> = {}): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null) params.set(key, String(value))
  }
  return params
}

/**
 * The request's URL. A path is refused unless it stays on the API's origin and survives URL
 * parsing as written, so the reader's token can't be sent elsewhere or to another endpoint.
 * The error leaves the path out, which can hold a username.
 */
function apiUrl(path: string): URL {
  const base = new URL(env.REDDIT_API_BASE)
  const url = URL.parse(path, base)
  if (url?.origin !== base.origin || url.pathname !== path) {
    throw new Error('Refused a Reddit API path')
  }
  return url
}

/** Lets go of a body nobody will read, which would otherwise hold its connection. */
function discard(response: Response): void {
  // A body already read is locked, and needs no release.
  void response.body?.cancel().catch(() => {})
}

/** Whether a 404's body says the community was banned. Reads a few kilobytes at most. */
async function saysBanned(response: Response, signal: AbortSignal): Promise<boolean> {
  const reader = response.body?.getReader()
  if (!reader) return false
  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength
      if (size > NOT_FOUND_BODY_LIMIT) return false
      text += decoder.decode(chunk.value, { stream: true })
    }
    return BannedBody.safeParse(JSON.parse(text + decoder.decode())).success
  } catch (error) {
    // The timer also covers this read: a timeout is not "not banned".
    if (signal.aborted) throw error
    return false
  } finally {
    await reader.cancel().catch(() => {})
  }
}

/**
 * The single place the app talks to oauth.reddit.com.
 * Adds auth, the required User-Agent, and `raw_json=1` (so strings aren't HTML-escaped),
 * enforces the reader's rate-limit budget, and maps failures to typed errors. Returns parsed JSON as
 * `unknown`: callers must validate it with a schema.
 */
export async function redditFetch(path: string, request: RedditRequest): Promise<unknown> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  const combined = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout
  try {
    return await send(path, request, combined)
  } catch (error) {
    // The timer also covers reading the body; a caller's own abort is not ours to relabel.
    if (!(error instanceof RedditError) && timeout.aborted && !request.signal?.aborted) {
      throw new RedditTimeoutError()
    }
    throw error
  }
}

async function send(path: string, request: RedditRequest, signal: AbortSignal): Promise<unknown> {
  const { token, method = 'GET', query, form, json } = request
  const url = apiUrl(path)

  const wait = secondsUntilAllowed(token)
  if (wait > 0) throw new RedditRateLimitError(wait)

  const params = toSearchParams(query)
  params.set('raw_json', '1')
  url.search = params.toString()

  const answered = countRequest(token)
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': env.USER_AGENT,
      Accept: 'application/json',
      ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
      ...(json === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: form ? toSearchParams(form) : json === undefined ? undefined : JSON.stringify(json),
    cache: 'no-store',
    redirect: 'manual',
    signal,
  }).finally(answered)

  recordRateLimit(token, response.headers)

  if (response.status === 401) {
    discard(response)
    forgetReader(readerOf(token))
    throw new RedditAuthError()
  }
  if (response.status === 404) {
    // Reddit answers 404 for a banned community too, and only its body says which.
    if (/^\/r\/[^/+]+\//.test(path) && (await saysBanned(response, signal))) {
      throw new RedditForbiddenError('banned')
    }
    discard(response)
    throw new RedditNotFoundError()
  }
  if (response.status === 429) {
    discard(response)
    const reset = Number.parseFloat(response.headers.get('x-ratelimit-reset') ?? '')
    const seconds = Number.isFinite(reset) ? Math.ceil(reset) : 60
    recordRefusal(token, seconds)
    throw new RedditRateLimitError(seconds)
  }
  if (response.status === 403) {
    const body = ForbiddenBody.safeParse(await response.json().catch(() => ({})))
    const reason =
      (body.success && body.data.reason && FORBIDDEN_REASONS[body.data.reason]) || 'unknown'
    throw new RedditForbiddenError(reason)
  }
  // Reddit redirects banned/nonexistent subreddits to HTML pages instead of 404ing.
  if (response.status >= 300 && response.status < 400) {
    discard(response)
    if (method === 'GET') throw new RedditNotFoundError()
    throw new RedditApiError(`Unexpected redirect from ${redactEndpoint(path)}`, response.status)
  }
  if (!response.ok) {
    const body = ErrorBody.safeParse(await response.json().catch(() => ({})))
    throw new RedditApiError(
      `Reddit returned ${response.status} for ${redactEndpoint(path)}`,
      response.status,
      body.success ? body.data.reason : undefined,
      null,
      body.success ? body.data.explanation : undefined,
    )
  }

  const text = await response.text()
  if (text === '') return {}
  try {
    return JSON.parse(text) as unknown
  } catch {
    if (method === 'GET') throw new RedditNotFoundError()
    throw new RedditApiError(`Non-JSON response from ${redactEndpoint(path)}`, response.status)
  }
}
