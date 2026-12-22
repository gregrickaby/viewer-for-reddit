'use client'

import { EmptyState } from '@/components/design/ui/empty-state'
import { useCountdown } from '@/components/islands/hooks/use-countdown'
import { RetryButton } from '@/components/islands/retry-button'
import { countdownTime } from '@/lib/format'

/**
 * What a section shows when Reddit says to slow down: the wait comes from the server's error and
 * counts down, and Try again stays off until it ends. `endsAt` is when it ends, in epoch
 * milliseconds.
 */
export function RateLimitedPanel({ endsAt, seconds }: { endsAt: number; seconds: number }) {
  const left = useCountdown(seconds, endsAt)

  return (
    <EmptyState
      action={
        <>
          <RetryButton waiting={left > 0} />
          {/* In the page before the wait ends, so its words are announced when they arrive. */}
          <span className="visually-hidden" role="status">
            {left > 0 ? '' : 'You can try again now.'}
          </span>
        </>
      }
      alert="title"
      title="Reddit is asking us to slow down"
    >
      {left > 0 ? <>Try again in {countdownTime(left)}.</> : 'You can try again now.'}
    </EmptyState>
  )
}
