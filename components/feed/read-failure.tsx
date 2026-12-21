import { EmptyState } from '@/components/design/empty-state'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { RetryButton } from '@/components/islands/retry-button'
import { waitTime } from '@/lib/format'
import { logger } from '@/lib/logger'
import { RedditRateLimitError } from '@/lib/reddit/errors'
import { handleReadError } from '@/lib/reddit/read-errors'

/** What a section shows when Reddit says to slow down: the wait comes from the server's error. */
export function RateLimitedPanel({ seconds }: { seconds: number }) {
  return (
    <EmptyState action={<RetryButton />} alert title="Reddit is asking us to slow down">
      Try again in {waitTime(seconds)}.
    </EmptyState>
  )
}

/**
 * The panel for a rate-limited read. It records the wait once, as a warning with no address or
 * search words, because a drawn rate limit no longer reaches the request error log.
 */
export function rateLimited(error: RedditRateLimitError) {
  logger.warn('[reddit:rate-limit] read drawn as rate limited', {
    resetSeconds: error.resetSeconds,
  })
  return <RateLimitedPanel seconds={error.resetSeconds} />
}

/**
 * What a section does with a failed Reddit read, as something to render: a rate limit shows how
 * long to wait, a forbidden community its reason, and everything else is `handleReadError`'s.
 * `community` is the one community the read was for, when it was for one.
 */
export function readFailure(error: unknown, community?: string) {
  if (error instanceof RedditRateLimitError) return rateLimited(error)
  return <ForbiddenPanel community={community} reason={handleReadError(error)} />
}
