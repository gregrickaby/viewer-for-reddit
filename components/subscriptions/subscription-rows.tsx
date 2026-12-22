import { ListRow, ListRows } from '@/components/design/ui/list-row'
import { previewText } from '@/components/feed/preview-text'
import { LeaveButton } from '@/components/islands/leave-button'
import { AddToMultiMenu } from '@/components/multi/add-to-multi-menu'
import { compactNumber, taglineOf } from '@/lib/format'
import type { MultiView, SubredditView } from '@/lib/view-models'

import styles from './subscription-rows.module.css'

function detailsOf(item: SubredditView): string | undefined {
  const parts: string[] = []
  if (item.kind === 'community' && item.subscribers !== null) {
    parts.push(`${compactNumber(item.subscribers)} members`)
  }
  if (item.nsfw) parts.push('NSFW')
  return parts.length > 0 ? parts.join(' · ') : undefined
}

/**
 * The rows of the Subscriptions page: each community or person with the button that leaves
 * after asking, and on communities the menu that adds them to a custom feed.
 */
export function SubscriptionRows({
  blurNsfw = false,
  items,
  multis,
}: {
  blurNsfw?: boolean
  items: SubredditView[]
  multis: MultiView[] | undefined
}) {
  return (
    <ListRows>
      {items.map((item) => (
        <ListRow
          actions={
            <div className={styles.actions}>
              {multis && item.kind === 'community' ? (
                <AddToMultiMenu
                  label={`r/${item.name}`}
                  member={item.name}
                  multis={multis}
                  size="sm"
                />
              ) : null}
              <LeaveButton kind={item.kind} name={item.name} />
            </div>
          }
          blurred={blurNsfw && item.nsfw}
          community={item.kind === 'community'}
          description={previewText(item.description)}
          details={detailsOf(item)}
          href={item.href}
          key={item.fullname}
          name={`${item.kind === 'user' ? 'u/' : 'r/'}${item.name}`}
          src={item.icon}
          tagline={item.kind === 'community' ? taglineOf(item.title, item.name) : undefined}
        />
      ))}
    </ListRows>
  )
}
