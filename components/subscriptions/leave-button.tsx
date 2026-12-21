'use client'

import { useId } from 'react'

import { setSubscription } from '@/app/actions/subscriptions'
import { Button } from '@/components/design/button'
import { ConfirmPanel } from '@/components/design/confirm-panel'
import { useEnhancedForm } from '@/components/islands/use-enhanced-form'

/**
 * Joined or Following on the Subscriptions page. It opens a panel that asks first; the panel's
 * own form leaves or unfollows, and posts without script.
 */
export function LeaveButton({ kind, name }: { kind: 'community' | 'user'; name: string }) {
  const id = useId()
  const label = kind === 'user' ? `u/${name}` : `r/${name}`
  const [on, verb] = kind === 'user' ? ['Following', 'Unfollow'] : ['Joined', 'Leave']

  const { formProps, isPending } = useEnhancedForm(setSubscription, {
    transitionType: 'list-change',
    optimistic: () => document.getElementById(id)?.hidePopover(),
    success: () => (kind === 'user' ? `Unfollowed ${label}` : `Left ${label}`),
  })

  return (
    <>
      <Button aria-label={`${on} ${label}`} popoverTarget={id} size="sm" variant="outlined">
        {on}
      </Button>
      <ConfirmPanel
        body={
          kind === 'user'
            ? 'You will stop seeing their posts in your feeds.'
            : 'You can join again at any time.'
        }
        confirm={
          <form {...formProps}>
            <input name="name" type="hidden" value={name} />
            <input name="kind" type="hidden" value={kind} />
            <input name="subscribe" type="hidden" value="false" />
            <Button aria-busy={isPending} size="sm" type="submit">
              {verb}
            </Button>
          </form>
        }
        id={id}
        title={`${verb} ${label}?`}
      />
    </>
  )
}
