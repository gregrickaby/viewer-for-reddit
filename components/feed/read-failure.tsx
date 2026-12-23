import { RateLimitedPanel } from '@/components/errors/rate-limited-panel'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { ReloadOnReturn } from '@/components/islands/reload-on-return'
import { logger } from '@/lib/logger'
import { RedditRateLimitError } from '@/lib/reddit/errors'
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
 * What a section does with a failed Reddit read, as something to render: a rate limit shows how
 * long to wait, a forbidden community its reason, and everything else is `handleReadError`'s.
 * `community` is the one community the read was for, when it was for one.
 */
export function readFailure(error: unknown, community?: string) {
  if (error instanceof RedditRateLimitError) return rateLimited(error)
  const reason = handleReadError(error)
  const panel = <ForbiddenPanel community={community} reason={reason} />
  // The reader can opt in to a quarantined community on reddit.com, and an unknown reason can
  // pass. The other reasons are Reddit's answer, and asking again would drop every kept page.
  return reason === 'quarantined' || reason === 'unknown' ? (
    <ReloadOnReturn>{panel}</ReloadOnReturn>
  ) : (
    panel
  )
}
