import { ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import type { ForbiddenReason } from '@/lib/reddit/errors'

const COPY: Record<ForbiddenReason, { title: string; detail: string }> = {
  private: {
    title: 'This community is private',
    detail: 'Only approved members can see its posts.',
  },
  quarantined: {
    title: 'This community is quarantined',
    detail: 'Reddit requires opting in on reddit.com before its posts can be shown.',
  },
  banned: {
    title: 'This community was banned',
    detail: "Reddit has banned it, so there's nothing to show.",
  },
  gold_only: {
    title: 'This community is for Reddit Premium members',
    detail: 'Reddit only shows it to Premium accounts.',
  },
  unknown: {
    title: "Reddit won't show this",
    detail: 'Reddit refused access to this page.',
  },
}

/** The message for a 403 from Reddit, with a link out when there is somewhere to go. */
export function ForbiddenMessage({
  reason,
  url,
}: {
  reason: ForbiddenReason
  url?: string | null
}) {
  const { title, detail } = COPY[reason]
  return (
    <EmptyState
      action={
        url ? (
          <ButtonLink href={url} rel="noopener noreferrer" target="_blank" variant="secondary">
            Open on Reddit
          </ButtonLink>
        ) : undefined
      }
      title={title}
    >
      {detail}
    </EmptyState>
  )
}
