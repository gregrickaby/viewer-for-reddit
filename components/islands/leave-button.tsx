'use client'

import { useId } from 'react'

import { setSubscription } from '@/app/actions/subscriptions'
import { Button } from '@/components/design/ui/button'
import { ConfirmPanel } from '@/components/design/ui/confirm-panel'
import { useEnhancedForm } from '@/components/islands/hooks/use-enhanced-form'

/**
 * Focus for a keyboard reader once this row is gone: the next row's link, else the previous
 * one's, else the list's section. Without it focus falls back to the top of the page.
 */
function focusAfterRow(panelId: string) {
  const row = document.getElementById(panelId)?.closest('li')
  const link = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector('a')
  if (link) return link.focus()
  const section = row?.closest('section')
  if (section) {
    section.tabIndex = -1
    section.focus()
  }
}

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
    success: () => {
      focusAfterRow(id)
      return kind === 'user' ? `Unfollowed ${label}` : `Left ${label}`
    },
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
            <Button
              aria-busy={isPending}
              aria-disabled={isPending}
              // A second press while the first is on its way sends nothing.
              onClick={(event) => {
                if (isPending) event.preventDefault()
              }}
              type="submit"
            >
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
