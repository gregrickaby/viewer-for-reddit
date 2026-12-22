import { ForbiddenMessage } from '@/components/errors/forbidden-message'
import { safeLinkUrl } from '@/lib/media/url'
import type { ForbiddenReason } from '@/lib/reddit/errors'
import { isSubredditName } from '@/lib/reddit/names'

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
  const url =
    reason === 'quarantined' && community && isSubredditName(community)
      ? safeLinkUrl(`https://www.reddit.com/r/${community}`)
      : null
  return <ForbiddenMessage reason={reason} url={url} />
}
