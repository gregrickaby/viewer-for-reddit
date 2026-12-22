import 'server-only'

import { notFound, redirect, unstable_rethrow } from 'next/navigation'

import { expiredSignOutUrl } from '@/lib/auth/ended'

import {
  RedditAuthError,
  RedditForbiddenError,
  RedditNotFoundError,
  type ForbiddenReason,
} from './errors'

/**
 * What a page section does with a failed Reddit read:
 * - an expired session signs out,
 * - a missing thing is the route's not-found page,
 * - a forbidden community returns its reason, for an inline panel,
 * - anything else is rethrown to the nearest `FeedError`, which offers a retry.
 */
export function handleReadError(error: unknown): ForbiddenReason {
  unstable_rethrow(error)
  if (error instanceof RedditAuthError) redirect(expiredSignOutUrl())
  if (error instanceof RedditNotFoundError) notFound()
  if (error instanceof RedditForbiddenError) return error.reason
  throw error
}
