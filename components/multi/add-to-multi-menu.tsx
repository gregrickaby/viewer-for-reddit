import { FeedMemberMenu } from '@/components/islands/feed-member-toggle'
import type { MultiView } from '@/lib/view-models'

/**
 * "+ Multi": a button that opens a panel listing the viewer's editable custom feeds, each with a
 * tick for whether it includes this member. `member` is the member name (`pics`, or `u_spez` for
 * a person); `label` is how it reads (`r/pics`, `u/spez`).
 */
export function AddToMultiMenu({
  member,
  label,
  multis,
  size,
}: {
  member: string
  label: string
  multis: MultiView[]
  /** The button's height: `sm` beside other actions in a list row. */
  size?: 'default' | 'sm'
}) {
  const lower = member.toLowerCase()
  const feeds = multis
    .filter((multi) => multi.canEdit)
    .map((multi) => ({
      name: multi.name,
      label: multi.displayName,
      member: multi.subreddits.some((name) => name.toLowerCase() === lower),
    }))

  return <FeedMemberMenu feeds={feeds} label={label} size={size} subreddit={member} />
}
