import 'server-only'

import { headers } from 'next/headers'
import { cache } from 'react'

import { PATH_HEADER } from './next-param'

/** The address this request asked for, for reads that can't wait for `headers()`. */
const requested = cache((): { path: string | null } => ({ path: null }))

/** Reads the address from the proxy's header and keeps it for the rest of the request. */
export async function rememberPath(): Promise<string | null> {
  // Returned from a local: outside a render, `requested()` is a new object on every call.
  let path: string | null = null
  try {
    path = (await headers()).get(PATH_HEADER)
  } catch {
    // No request to read, so the sign-in that follows goes to the home feed.
  }
  requested().path = path
  return path
}

/**
 * Where an ended session goes: the signout route, which clears the cookies, with the page to
 * return to after signing in again when it is known.
 */
export function expiredSignOutUrl(path = requested().path): '/api/auth/signout' {
  const query = new URLSearchParams({ reason: 'expired' })
  if (path) query.set('next', path)
  return `/api/auth/signout?${query}` as '/api/auth/signout'
}
