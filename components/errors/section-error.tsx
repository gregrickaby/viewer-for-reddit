import { Button } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'

/** What a section shows when its read failed (`FeedError`). */
export function SectionError({
  headingLevel,
  onRetry,
  title,
}: {
  /** 1 where the message is all the page shows. */
  headingLevel?: 1
  onRetry: () => void
  title: string
}) {
  return (
    <EmptyState
      action={
        <Button onClick={onRetry} size="sm">
          Try again
        </Button>
      }
      alert
      headingLevel={headingLevel}
      title={title}
    >
      Reddit may be busy or rate-limiting us.
    </EmptyState>
  )
}
