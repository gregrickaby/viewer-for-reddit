'use server'

import { refresh } from 'next/cache'

import type { ActionResult } from '@/lib/actions/result'
import { formText, invalid, runAction } from '@/lib/actions/run-action'
import { isSubredditName, isUsername } from '@/lib/reddit/names'
import { setSubscription as setRedditSubscription } from '@/lib/reddit/writes'

/**
 * Join or leave a community, or follow or unfollow a person.
 * Re-renders, so the sidebar and every button settle on Reddit's state.
 */
export async function setSubscription(
  formData: FormData,
): Promise<ActionResult<{ subscribed: boolean }>> {
  if (!(formData instanceof FormData)) return invalid()
  const name = formText(formData, 'name')
  const kind = formData.get('kind')
  const subscribe = formData.get('subscribe')
  if (subscribe !== 'true' && subscribe !== 'false') return invalid()
  if (kind === 'community' ? !isSubredditName(name) : kind !== 'user' || !isUsername(name)) {
    return invalid()
  }

  return runAction(
    async () => {
      await setRedditSubscription(kind === 'user' ? `u_${name}` : name, subscribe === 'true')
      refresh()
      return { subscribed: subscribe === 'true' }
    },
    { write: true },
  )
}
