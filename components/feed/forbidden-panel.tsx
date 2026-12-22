import { ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import { safeLinkUrl } from '@/lib/media/url'
import type { ForbiddenReason } from '@/lib/reddit/errors'
import { isSubredditName } from '@/lib/reddit/names'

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

/**
 * An inline page state for a 403 from Reddit. A quarantined community can be opted into on
 * reddit.com, so with its name it links there.
 */
export function ForbiddenPanel({
  community,
  reason,
}: {
  community?: string
  reason: ForbiddenReason
}) {
  const { title, detail } = COPY[reason]
  const url =
    reason === 'quarantined' && community && isSubredditName(community)
      ? safeLinkUrl(`https://www.reddit.com/r/${community}`)
      : null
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
