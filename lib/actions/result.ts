/*
 * What every Server Action returns. Types only, so islands can
 * import it.
 */

type ActionErrorCode =
  | 'INVALID'
  | 'RATE_LIMITED'
  | 'FORBIDDEN'
  | 'SCOPE'
  | 'NOT_FOUND'
  | 'UNAVAILABLE'
  | 'REDDIT'
  | 'SIGNED_OUT'
  | 'UNKNOWN'

export interface ActionError {
  code: ActionErrorCode
  message: string
  /**
   * A rate limit's wait, for a page to count down: how long, and when it ends in epoch
   * milliseconds. Only a request the page makes by itself (`runInPlace`) carries it.
   */
  wait?: { seconds: number; endsAt: number }
}

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: ActionError }
