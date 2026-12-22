import { ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'

/** Reddit said 404: a community, user, or post that doesn't exist. */
export default function NotFound() {
  return (
    <EmptyState
      action={
        <ButtonLink href="/home" transitionTypes={['nav-back']}>
          Back to Home
        </ButtonLink>
      }
      headingLevel={1}
      title="Nothing here"
    >
      Reddit couldn&apos;t find that. It may have been deleted, or the name may be misspelled.
    </EmptyState>
  )
}
