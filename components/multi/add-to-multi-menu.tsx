import type { Route } from 'next'
import Link from 'next/link'
import { useId } from 'react'

import { Button } from '@/components/design/button'
import { MembershipToggle } from '@/components/islands/membership-toggle'
import type { MultiView } from '@/lib/view-models'

import styles from './add-to-multi-menu.module.css'

/**
 * "+ Multi": a popover listing the viewer's editable multis, each with a
 * checkmark for whether it includes this member. `member` is the multi member
 * name (`pics`, or `u_spez` for a person); `label` is how it reads (`r/pics`, `u/spez`).
 */
export function AddToMultiMenu({
  member,
  label,
  multis,
  design = false,
}: {
  member: string
  label: string
  multis: MultiView[]
  /** Draws the trigger as the redesign's outlined button. Today's look without it. */
  design?: boolean
}) {
  const id = useId()
  const editable = multis.filter((multi) => multi.canEdit)
  const lower = member.toLowerCase()

  return (
    <div className={styles.root}>
      {design ? (
        <Button aria-label={`Add ${label} to a multireddit`} popoverTarget={id} variant="outlined">
          + Multi
        </Button>
      ) : (
        <button
          aria-label={`Add ${label} to a multireddit`}
          className={styles.trigger}
          popoverTarget={id}
          type="button"
        >
          + Multi <span aria-hidden="true">▾</span>
        </button>
      )}
      <div className={styles.menu} id={id} popover="auto">
        <p className={styles.heading}>Add {label} to…</p>
        {editable.length > 0 ? (
          <ul className={styles.list} role="list">
            {editable.map((multi) => (
              <li key={multi.name}>
                <MembershipToggle
                  key={String(multi.subreddits.some((name) => name.toLowerCase() === lower))}
                  label={multi.displayName}
                  member={multi.subreddits.some((name) => name.toLowerCase() === lower)}
                  memberLabel={label}
                  multi={multi.name}
                  subreddit={member}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>You don&apos;t have any multireddits yet.</p>
        )}
        <Link className={styles.manage} href={'/multis' as Route}>
          Manage multireddits →
        </Link>
      </div>
    </div>
  )
}
