'use client'

import { useSyncExternalStore } from 'react'

import { BackLink } from '@/components/design/back-link'
import { HOVER_CARD_ID, hoverCardTarget } from '@/lib/hover-card'

import { previousSnapshot, subscribe, type Previous } from './thread-back-link'

/**
 * The round back button above a post. The server renders it pointing at the community, which
 * works without JavaScript. Once hydrated, if the reader came from a page in this tab, it names
 * that page and goes back in history to it, so a feed comes back where they left it.
 */
export function DesignThreadBackLink({ subreddit, postId }: { subreddit: string; postId: string }) {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => previousSnapshot(postId),
    () => null,
  )
  const previous = snapshot ? (JSON.parse(snapshot) as Previous) : null
  const href = previous?.href ?? `/r/${subreddit}`

  return (
    <BackLink
      href={href}
      interestfor={hoverCardTarget(href.split('?')[0]!) ? HOVER_CARD_ID : undefined}
      label={previous?.label ?? `r/${subreddit}`}
      onClick={(event) => {
        // A modified or middle click opens `href` in a new tab, as any link would.
        const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
        if (!previous || modified || event.button !== 0) return
        event.preventDefault()
        window.history.go(-previous.steps)
      }}
    />
  )
}
