'use client'

import { useOptimistic, useState } from 'react'

import { setMembership } from '@/app/actions/multis'

import styles from './membership-toggle.module.css'
import { useEnhancedForm } from './use-enhanced-form'

export interface MembershipToggleProps {
  /** The multi's URL name. */
  multi: string
  /** The multi member name: a community, or `u_<username>` for a person. */
  subreddit: string
  /** How the member reads, e.g. `u/spez`. Defaults to `r/<subreddit>`. */
  memberLabel?: string
  member: boolean
  /** What the checkmark row says, e.g. the multi's display name. */
  label: string
  /** `check`: a checkmark row (menus). `button`: an Add/Remove button (editor rows). */
  variant?: 'check' | 'button'
}

/**
 * Adds or removes one community or person from a multi. The checkmark or
 * button flips at once; the action re-renders, so lists settle on Reddit's state.
 */
export function MembershipToggle({
  multi,
  subreddit,
  memberLabel = `r/${subreddit}`,
  member,
  label,
  variant = 'check',
}: MembershipToggleProps) {
  const [confirmed, setConfirmed] = useState(member)
  const [view, setView] = useOptimistic(confirmed)

  const { formProps, isPending } = useEnhancedForm(setMembership, {
    transitionType: 'list-change',
    optimistic: (formData) => setView(formData.get('member') === 'true'),
    success: (result) =>
      result.data.member
        ? `Added ${memberLabel} to ${label}`
        : `Removed ${memberLabel} from ${label}`,
    settled: (result) => {
      if (result.ok) setConfirmed(result.data.member)
    },
  })

  return (
    <form {...formProps} className={styles.root}>
      <input name="multi" type="hidden" value={multi} />
      <input name="subreddit" type="hidden" value={subreddit} />
      <input name="member" type="hidden" value={String(!view)} />
      {variant === 'check' ? (
        <button aria-busy={isPending} aria-pressed={view} className={styles.check} type="submit">
          <span aria-hidden="true" className={styles.mark}>
            {view ? (
              <svg focusable="false" height="12" viewBox="0 0 12 12" width="12">
                <path d="M2.5 6.5l2.5 2.5 4.5-5.5" />
              </svg>
            ) : null}
          </span>
          {label}
        </button>
      ) : (
        <button
          aria-busy={isPending}
          aria-label={`${view ? 'Remove' : 'Add'} ${memberLabel} ${view ? 'from' : 'to'} ${label}`}
          className={`${styles.button} ${view ? styles.remove : styles.add}`}
          type="submit"
        >
          {view ? 'Remove' : 'Add'}
        </button>
      )}
    </form>
  )
}
