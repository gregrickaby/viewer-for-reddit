import { EmptyState } from '@/components/design/ui/empty-state'

/** What a live thread shows before it has any update to list. */
export function LiveEmpty({ live }: { live: boolean }) {
  return (
    <EmptyState title="No updates yet">
      {live
        ? 'New updates show up here as they are posted.'
        : 'This live thread ended without any updates.'}
    </EmptyState>
  )
}
