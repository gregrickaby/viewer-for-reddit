import { AddToFeedMenu } from '@/components/design/add-to-feed-menu'
import { FeedMemberCheckbox } from '@/components/islands/feed-member-toggle'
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
  /** Kept for callers that still pass it: the button is always the design button. */
  design?: boolean
  /** The button's height: `sm` beside other actions in a list row. */
  size?: 'default' | 'sm'
}) {
  const editable = multis.filter((multi) => multi.canEdit)
  const lower = member.toLowerCase()

  return (
    <AddToFeedMenu empty={editable.length === 0} label={label} manageHref="/multis" size={size}>
      {editable.map((multi) => {
        const on = multi.subreddits.some((name) => name.toLowerCase() === lower)
        return (
          <li key={multi.name}>
            <FeedMemberCheckbox
              key={String(on)}
              label={multi.displayName}
              member={on}
              memberLabel={label}
              multi={multi.name}
              subreddit={member}
            />
          </li>
        )
      })}
    </AddToFeedMenu>
  )
}
