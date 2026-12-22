'use client'

import { useSyncExternalStore } from 'react'

/*
 * Comments and edits sent and not yet answered. Offline, Next holds them until the connection
 * returns, and closing the page would lose them. The count follows the send, not the box that
 * sent it, which can go while it waits.
 */
let waiting = 0
const listeners = new Set<() => void>()

function add(count: number) {
  waiting += count
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** A comment is on its way. Pair each call with `commentAnswered`. */
export function commentSent() {
  add(1)
}

export function commentAnswered() {
  add(-1)
}

/** Whether any comment or edit is still waiting for its answer. */
export function useCommentWaiting(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => waiting > 0,
    () => false,
  )
}
