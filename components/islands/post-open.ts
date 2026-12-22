'use client'

import { createContext, use, useLayoutEffect, useSyncExternalStore } from 'react'

/** True inside a post opened over the page (`PostStack`). */
export const InPost = createContext(false)

let openPosts = 0
const listeners = new Set<() => void>()

/** Calls `onChange` when a post opens or closes. Returns the function that stops it. */
export function watchPostOpen(onChange: () => void) {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

function setOpen(change: number) {
  openPosts += change
  for (const onChange of listeners) onChange()
}

/** Whether a post is open over the page on screen. A hidden page's post doesn't count. */
export function isPostOpen() {
  return openPosts > 0
}

/**
 * Counts the calling component as a post open over the page while it is mounted.
 * A layout effect, so polling under the post stops before the first paint.
 */
export function useMarkPostOpen() {
  useLayoutEffect(() => {
    setOpen(1)
    return () => setOpen(-1)
  }, [])
}

/**
 * Whether a post is open over the page this island is on. The page stays
 * rendered under the post (hidden without a touch screen), so its polling should rest.
 * True for anything outside the post, the header and sidebar included, so a
 * poller in the shell would rest too.
 */
export function useUnderPost(): boolean {
  const inside = use(InPost)
  const open = useSyncExternalStore(
    watchPostOpen,
    () => openPosts > 0,
    () => false,
  )
  return open && !inside
}
