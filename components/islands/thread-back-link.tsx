'use client'

import { backLabel, stepsBeforePost } from '@/lib/back-label'

/** The page a reader came from: its name, its address, and how many entries back it is. */
export interface Previous {
  label: string
  href: string
  steps: number
}

export function subscribe(onChange: () => void) {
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
export function previousSnapshot(postId: string): string | null {
  const navigation = window.navigation
  if (!navigation?.currentEntry) return null
  const entries = navigation.entries()
  const current = navigation.currentEntry.index
  const steps = stepsBeforePost(entries, current, postId, window.location.origin)
  if (steps === null) return null
  const url = new URL(entries[current - steps]!.url!)
  const label = backLabel(url.pathname)
  if (!label) return null
  const previous: Previous = { label, href: url.pathname + url.search, steps }
  return JSON.stringify(previous)
}
