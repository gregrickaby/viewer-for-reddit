import 'server-only'

import { redirect, unstable_rethrow } from 'next/navigation'

import { expiredSignOutUrl, rememberPath } from '@/lib/auth/ended'
import { inPlace } from '@/lib/auth/in-place'
import { SessionUnavailableError } from '@/lib/auth/session'
import { logger } from '@/lib/logger'
import {
  RedditApiError,
  RedditAuthError,
  RedditForbiddenError,
  RedditNotFoundError,
  RedditRateLimitError,
  RedditScopeError,
  RedditTimeoutError,
} from '@/lib/reddit/errors'

import type { ActionError, ActionResult } from './result'

/** Reddit's form error codes, in words a person would use. */
const REDDIT_MESSAGES: Record<string, string> = {
  THREAD_LOCKED: 'This thread is locked.',
  TOO_OLD: 'This is archived and can no longer be changed.',
  RATELIMIT: "Reddit says you're doing that too often. Try again in a bit.",
  TOO_LONG: "That's too long for Reddit.",
  DELETED_COMMENT: 'That comment was deleted.',
  DELETED_LINK: 'That post was deleted.',
  NO_TEXT: 'Write something first.',
  USER_REQUIRED: 'Reddit needs you to sign in again.',
  SUBREDDIT_NOEXIST: "That community doesn't exist.",
  MULTI_EXISTS: 'You already have a custom feed with that name.',
  BAD_MULTI_NAME: "That name won't work. Use letters, numbers, and underscores (2–50).",
  MULTI_TOO_MANY: 'Reddit limits how many custom feeds you can have.',
}

/** A text field from a form. A file or a missing field reads as an empty string. */
export function formText(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === 'string' ? value : ''
}

export function invalid(message = "That request wasn't valid."): ActionResult<never> {
  return { ok: false, error: { code: 'INVALID', message } }
}

/** For a call that must not sign the reader out, so what they typed stays on the page. */
export function sessionEnded(): ActionResult<never> {
  return { ok: false, error: { code: 'SIGNED_OUT', message: REDDIT_MESSAGES.USER_REQUIRED! } }
}

/**
 * Runs a Server Action's work and turns every failure into an `ActionResult`: nothing raw
 * reaches the client. An expired session signs the user out, unless `keepPage` asks for a
 * result instead; Next's own control-flow errors pass through. A `write` that times out may
 * still have gone through, and its message says so.
 */
export async function runAction<T>(
  work: () => Promise<T>,
  {
    write = false,
    keepPage = false,
    timed = false,
  }: { write?: boolean; keepPage?: boolean; timed?: boolean } = {},
): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() }
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof RedditAuthError) {
      if (keepPage) return sessionEnded()
      redirect(expiredSignOutUrl(await rememberPath()))
    }
    const described = describe(error, write)
    if (timed && error instanceof RedditRateLimitError) {
      described.wait = { seconds: error.resetSeconds, endsAt: error.endsAt }
    }
    return { ok: false, error: described }
  }
}

/**
 * For a request a page makes by itself, such as loading the next posts: an ended session is
 * answered, never signed out on, so the reader keeps their place.
 */
export function runInPlace<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  return inPlace.run(true, () => runAction(work, { keepPage: true, timed: true }))
}

function describe(error: unknown, write: boolean): ActionError {
  if (error instanceof SessionUnavailableError) {
    return { code: 'UNAVAILABLE', message: error.message }
  }
  if (error instanceof RedditRateLimitError) {
    return {
      code: 'RATE_LIMITED',
      message: `Reddit is rate-limiting us. Try again in ${error.resetSeconds}s.`,
    }
  }
  if (error instanceof RedditTimeoutError) {
    return {
      code: 'UNAVAILABLE',
      message: write
        ? 'Reddit took too long to answer. Reload to see whether it went through.'
        : 'Reddit took too long to answer. Try again.',
    }
  }
  if (error instanceof RedditScopeError) {
    return { code: 'SCOPE', message: 'Sign in again to allow that.' }
  }
  if (error instanceof RedditForbiddenError) {
    return { code: 'FORBIDDEN', message: "Reddit doesn't allow that here." }
  }
  if (error instanceof RedditNotFoundError) {
    return { code: 'NOT_FOUND', message: 'That no longer exists on Reddit.' }
  }
  if (error instanceof RedditApiError) {
    const known = error.code ? REDDIT_MESSAGES[error.code] : undefined
    return {
      code: 'REDDIT',
      message: known ?? error.explanation ?? "Reddit couldn't do that. Try again.",
    }
  }
  logger.error('[action] unexpected failure', {
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  })
  return { code: 'UNKNOWN', message: 'Something went wrong. Try again.' }
}
