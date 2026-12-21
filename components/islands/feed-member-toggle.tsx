'use client'

import { useOptimistic, useState } from 'react'

import { setMembership } from '@/app/actions/multis'
import { Button } from '@/components/design/button'
import { Checkbox } from '@/components/design/checkbox'

import { useEnhancedForm } from './use-enhanced-form'

interface FeedMemberToggleProps {
  /** The custom feed's URL name. */
  multi: string
  /** The member name: a community, or `u_<username>` for a person. */
  subreddit: string
  /** How the member reads, such as `u/spez`. Defaults to `r/<subreddit>`. */
  memberLabel?: string
  member: boolean
  /** The feed's name as the reader knows it. */
  label: string
}

/** One form that adds or removes a member, flipping at once and settling on Reddit's answer. */
function useMembership({
  member,
  label,
  memberLabel,
}: Pick<FeedMemberToggleProps, 'member' | 'label'> & { memberLabel: string }) {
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
  return { formProps, isPending, view }
}

function Fields({
  multi,
  subreddit,
  view,
}: Pick<FeedMemberToggleProps, 'multi' | 'subreddit'> & { view: boolean }) {
  return (
    <>
      <input name="multi" type="hidden" value={multi} />
      <input name="subreddit" type="hidden" value={subreddit} />
      <input name="member" type="hidden" value={String(!view)} />
    </>
  )
}

/**
 * A tick row of the "+ Multi" menu: a form holding a design `Checkbox`, so a tick saves without
 * script and the menu stays open.
 */
export function FeedMemberCheckbox(props: FeedMemberToggleProps) {
  const { formProps, isPending, view } = useMembership({
    ...props,
    memberLabel: props.memberLabel ?? `r/${props.subreddit}`,
  })
  return (
    <form {...formProps}>
      <Fields multi={props.multi} subreddit={props.subreddit} view={view} />
      <Checkbox aria-busy={isPending || undefined} checked={view} label={props.label} />
    </form>
  )
}

/** An Add or Remove button of the editor's rows, in a form of its own. */
export function FeedMemberButton(props: FeedMemberToggleProps) {
  const memberLabel = props.memberLabel ?? `r/${props.subreddit}`
  const { formProps, isPending, view } = useMembership({ ...props, memberLabel })
  return (
    <form {...formProps}>
      <Fields multi={props.multi} subreddit={props.subreddit} view={view} />
      <Button
        aria-busy={isPending || undefined}
        aria-label={`${view ? 'Remove' : 'Add'} ${memberLabel} ${view ? 'from' : 'to'} ${props.label}`}
        size="sm"
        type="submit"
        variant={view ? 'secondary' : 'primary'}
      >
        {view ? 'Remove' : 'Add'}
      </Button>
    </form>
  )
}
