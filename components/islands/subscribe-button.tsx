'use client'

import { useOptimistic, useState } from 'react'

import { setSubscription } from '@/app/actions/subscriptions'
import { Button } from '@/components/design/ui/button'
import { useEnhancedForm } from '@/components/islands/hooks/use-enhanced-form'

import styles from './subscribe-button.module.css'

interface SubscribeButtonProps {
  /** A subreddit name, or a username for `kind: 'user'`. */
  name: string
  kind: 'community' | 'user'
  subscribed: boolean
  /** Leaves the button's name as its visible text. For a row that already names the community or person next to it. */
  plain?: boolean
}

/**
 * Join/Joined, or Follow/Following: Join filled, Joined outlined. Flips at once; the action
 * re-renders the page, so the sidebar and every other button settle too.
 */
export function SubscribeButton({ name, kind, subscribed, plain = false }: SubscribeButtonProps) {
  const [confirmed, setConfirmed] = useState(subscribed)
  // Adopted here, not with a key, which would replace the button and drop keyboard focus.
  const [seen, setSeen] = useState(subscribed)
  if (seen !== subscribed) {
    setSeen(subscribed)
    setConfirmed(subscribed)
  }
  const [view, setView] = useOptimistic(confirmed)

  const { formProps, isPending } = useEnhancedForm(setSubscription, {
    transitionType: 'list-change',
    optimistic: (formData) => {
      setView(formData.get('subscribe') === 'true')
    },
    success: (result) => {
      const target = kind === 'user' ? `u/${name}` : `r/${name}`
      if (kind === 'user') {
        return result.data.subscribed ? `Following ${target}` : `Unfollowed ${target}`
      }
      return result.data.subscribed ? `Joined ${target}` : `Left ${target}`
    },
    settled: (result) => {
      if (result.ok) setConfirmed(result.data.subscribed)
    },
  })

  const label = kind === 'user' ? `u/${name}` : `r/${name}`
  const [on, off] = kind === 'user' ? ['Following', 'Follow'] : ['Joined', 'Join']

  return (
    <form {...formProps} className={styles.root}>
      <input name="name" type="hidden" value={name} />
      <input name="kind" type="hidden" value={kind} />
      <input name="subscribe" type="hidden" value={String(!view)} />
      <Button
        aria-busy={isPending}
        aria-label={plain ? undefined : `${view ? on : off} ${label}`}
        aria-pressed={view}
        data-dd-action-name={view ? on : off}
        type="submit"
        variant={view ? 'outlined' : 'primary'}
      >
        {view ? on : off}
      </Button>
    </form>
  )
}
