/*
 * What every Server Action returns. Types only, so islands can
 * import it.
 */

export type ActionErrorCode =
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
}

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: ActionError }
