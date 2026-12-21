import 'server-only'

import { unstable_rethrow } from 'next/navigation'

import { logger } from '@/lib/logger'

/**
 * A read the page can do without. A failed read logs one warning and gives `fallback`, so the
 * rest of the page still renders. Only the error's name is logged: never its message, the search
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
    logger.warn(`[reddit:${label}] read failed`, {
      error: error instanceof Error ? error.name : 'unknown',
    })
    return fallback
  }
}
