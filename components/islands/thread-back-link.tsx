'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { useSyncExternalStore } from 'react'

import { backLabel, isPostPath } from '@/lib/back-label'
import { HOVER_CARD_ID, hoverCardTarget } from '@/lib/hover-card'

/** The page a reader came from: its name, its address, and how many entries back it is. */
interface Previous {
  label: string
  href: string
  steps: number
}

function subscribe(onChange: () => void) {
  const navigation = window.navigation
  if (!navigation) return () => {}
  // Next pushes history entries inside an insertion effect, where React can't take an update.
  const notify = () => queueMicrotask(onChange)
  navigation.addEventListener('currententrychange', notify)
  return () => navigation.removeEventListener('currententrychange', notify)
}

/**
 * The page before this post in the tab's history, skipping entries the post added
 * itself (a comment sort, the `#comments` jump, more replies). Only a page of this
 * app in this same document counts: going back to it keeps its state and scroll.
 * A reload, a new tab, or a page from another site gives null. Returned as JSON,
 * so `useSyncExternalStore` sees a stable value.
 */
function previousSnapshot(postId: string): string | null {
  const navigation = window.navigation
  if (!navigation?.currentEntry) return null
  const entries = navigation.entries()
  const current = navigation.currentEntry.index
  for (let index = current - 1; index >= 0; index--) {
    const entry = entries[index]
    if (!entry?.url || !entry.sameDocument) return null
    const url = new URL(entry.url)
    if (url.origin !== window.location.origin) return null
    if (isPostPath(url.pathname, postId)) continue
    const label = backLabel(url.pathname)
    if (!label) return null
    const previous: Previous = { label, href: url.pathname + url.search, steps: current - index }
    return JSON.stringify(previous)
  }
  return null
}

/**
 * The breadcrumb above a post. The server renders `← r/{subreddit}`, which works
 * without JavaScript. Once hydrated, if the reader came from a page in this tab,
 * it names that page and goes back in history to it, so a feed comes back where
 * they left it instead of opening fresh at the top.
 */
export function ThreadBackLink({
  subreddit,
  postId,
  className,
}: {
  subreddit: string
  postId: string
  className?: string
}) {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => previousSnapshot(postId),
    () => null,
  )
  const previous = snapshot ? (JSON.parse(snapshot) as Previous) : null
  const href = previous?.href ?? `/r/${subreddit}`

  return (
    <Link
      className={className}
      href={href as Route}
      // A card only for a link back to a subreddit or user, not to Home or a search.
      interestfor={hoverCardTarget(href.split('?')[0]!) ? HOVER_CARD_ID : undefined}
      onClick={(event) => {
        // A modified or middle click opens `href` in a new tab, as any link would.
        const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
        if (!previous || modified || event.button !== 0) return
        event.preventDefault()
        window.history.go(-previous.steps)
      }}
      transitionTypes={['nav-back']}
    >
      {`← ${previous?.label ?? `r/${subreddit}`}`}
    </Link>
  )
}
