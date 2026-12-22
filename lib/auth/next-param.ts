import 'server-only'

import { plainPath } from '@/lib/plain-path'

/** The request header the proxy sets to the address asked for, for the sign-in that follows. */
export const PATH_HEADER = 'x-rv-path'

/** Keeps the sealed cookie that carries `next` through Reddit under the browser's 4 KB. */
const MAX_LENGTH = 2048

/** Addresses that do something to the session, which signing in must not lead to. */
const SESSION_PATHS = /^\/(?:api|signout)(?:\/|$)/

/**
 * Accept a post-login redirect target only if it is a same-origin relative path.
 * Anything else (absolute URLs, protocol-relative `//host`, backslash tricks,
 * encoded variants) falls back, preventing open redirects. So do `/api/` and `/signout`.
 * A long address loses its query, then gives way to the fallback.
 */
export function safeNext(value: string | null | undefined, fallback = '/home'): string {
  if (!value) return fallback

  let decoded: string
  try {
    decoded = decodeURIComponent(value)
  } catch {
    return fallback
  }

  for (const candidate of [value, decoded]) {
    if (
      !candidate.startsWith('/') ||
      candidate.startsWith('//') ||
      candidate.includes('\\') ||
      // Control characters can be normalized away by browsers into `//`.
      // oxlint-disable-next-line eslint/no-control-regex -- matching control characters is the check
      /[\u0000-\u001f\u007f]/.test(candidate)
    ) {
      return fallback
    }
  }

  // Resolve against a dummy origin: the result must stay on that origin.
  const url = new URL(value, 'https://app.invalid')
  if (url.origin !== 'https://app.invalid') return fallback

  if (url.pathname.startsWith('//') || SESSION_PATHS.test(plainPath(url.pathname))) return fallback

  const next = `${url.pathname}${url.search}${url.hash}`
  if (next.length <= MAX_LENGTH) return next
  return url.pathname.length <= MAX_LENGTH ? url.pathname : fallback
}
