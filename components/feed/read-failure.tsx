import type { ReactNode } from 'react'

import { RateLimitedPanel } from '@/components/errors/rate-limited-panel'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { ReloadOnReturn } from '@/components/islands/reload-on-return'
import { logger } from '@/lib/logger'
import { RedditRateLimitError, type ForbiddenReason } from '@/lib/reddit/errors'
import { handleReadError } from '@/lib/reddit/read-errors'

/**
 * The panel for a rate-limited read. It records the wait once, as a warning with no address or
 * search words, because a drawn rate limit no longer reaches the request error log.
 */
export function rateLimited(error: RedditRateLimitError) {
  logger.warn('[reddit:rate-limit] read drawn as rate limited', {
    resetSeconds: error.resetSeconds,
  })
  return (
    <ReloadOnReturn endsAt={error.endsAt}>
      <RateLimitedPanel endsAt={error.endsAt} seconds={error.resetSeconds} />
    </ReloadOnReturn>
  )
}

/**
 * A refusal's panel, asked for again on return when the answer can change: the reader can opt in
 * to a quarantined community on reddit.com, and an unknown reason can pass. The other reasons are
 * Reddit's answer, and asking again would drop every kept page.
 */
export function refused(reason: ForbiddenReason, panel: ReactNode) {
  const canPass = reason === 'quarantined' || reason === 'unknown'
  return canPass ? <ReloadOnReturn>{panel}</ReloadOnReturn> : panel
}

/**
 * What a section does with a failed Reddit read, as something to render: a rate limit shows how
 * long to wait, a forbidden community its reason, and everything else is `handleReadError`'s.
 * `community` is the one community the read was for, when it was for one.
 */
export function readFailure(error: unknown, community?: string) {
  if (error instanceof RedditRateLimitError) return rateLimited(error)
  const reason = handleReadError(error)
  return refused(reason, <ForbiddenPanel community={community} reason={reason} />)
}
