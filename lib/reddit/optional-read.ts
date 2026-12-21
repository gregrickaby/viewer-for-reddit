import 'server-only'

import { unstable_rethrow } from 'next/navigation'

import { logger } from '@/lib/logger'

import { RedditAuthError } from './errors'

/**
 * A read the page can do without. A failed read logs one warning and gives `fallback`, so the
 * rest of the page still renders. An expired session gives the fallback without a warning: it is
 * expected, and the page's main read signs the person out. Only the error's name is logged: never its message, the search
 * text or an account name. Next.js control-flow errors (redirect, not-found, prerender bail-outs)
 * are rethrown.
 */
export async function optionalRead<T>(
  label: string,
  read: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await read()
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof RedditAuthError) return fallback
    logger.warn(`[reddit:${label}] read failed`, {
      error: error instanceof Error ? error.name : 'unknown',
    })
    return fallback
  }
}
