import { EmptyState } from '@/components/design/ui/empty-state'
import { RetryButton } from '@/components/islands/retry-button'
import { waitTime } from '@/lib/format'

/** What a section shows when Reddit says to slow down: the wait comes from the server's error. */
export function RateLimitedPanel({ seconds }: { seconds: number }) {
  return (
    <EmptyState action={<RetryButton />} alert title="Reddit is asking us to slow down">
      Try again in {waitTime(seconds)}.
    </EmptyState>
  )
}
