import 'server-only'

import { fetchAppToken } from '@/lib/auth/oauth'
import { logger } from '@/lib/logger'

import { RedditAuthError } from './errors'
import { processMap } from './process-map'

/*
 * The app's own token, for reads no signed-in reader makes. It lives in memory only, and never
 * goes to a log or to `noteReader`.
 */

/** A token this close to its end is replaced, so it can't run out on the way to Reddit. */
const EARLY_MS = 60_000

const KEY = 'app'

const held = processMap<{ accessToken: string; expiresAt: number }>('app-token')
const asking = processMap<Promise<string>>('app-token-request')

async function requestToken(): Promise<string> {
  const result = await fetchAppToken()
  if (result.kind !== 'ok') {
    // `error` is Reddit's code or the fetch failure's message, never a token.
    logger.warn('[auth] app token request failed', result)
    throw new Error('No app token')
  }
  held.set(KEY, { accessToken: result.accessToken, expiresAt: result.expiresAt })
  return result.accessToken
}

/** The saved token, or a new one. Callers that arrive together share one request. */
function appToken(): Promise<string> {
  const token = held.get(KEY)
  if (token && token.expiresAt - EARLY_MS > Date.now()) return Promise.resolve(token.accessToken)

  let request = asking.get(KEY)
  if (!request) {
    request = requestToken().finally(() => asking.delete(KEY))
    asking.set(KEY, request)
  }
  return request
}

/** Runs `read` with the app's token, and drops a token Reddit turns down. */
export async function withAppToken<T>(read: (token: string) => Promise<T>): Promise<T> {
  const token = await appToken()
  try {
    return await read(token)
  } catch (error) {
    if (error instanceof RedditAuthError && held.get(KEY)?.accessToken === token) held.delete(KEY)
    throw error
  }
}
