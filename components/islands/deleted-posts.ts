'use client'

import { createListeners } from '@/lib/browser/listeners'

/*
 * The posts the reader deleted in this tab, by fullname. Every card of a post reads it, so a feed
 * under the post, or one gone back to, drops the card without another read from Reddit.
 */

const deleted = new Set<string>()
const listeners = createListeners()

export function markPostDeleted(fullname: string) {
  deleted.add(fullname)
  listeners.notify()
}

export function isPostDeleted(fullname: string): boolean {
  return deleted.has(fullname)
}

export function subscribeDeletedPosts(listener: () => void) {
  return listeners.subscribe(listener)
}
