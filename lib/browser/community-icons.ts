'use client'

import { useSyncExternalStore } from 'react'

import type { ScopeCommunity } from '@/lib/community-scope'

/*
 * The joined communities' pictures, handed from the sidebar's list to the search box's chip in
 * the browser, so the chip makes no read of its own. They are two islands with no shared parent.
 */

const NONE: ScopeCommunity[] = []
let communities = NONE
const listeners = new Set<() => void>()

export function setCommunityIcons(list: ScopeCommunity[]): void {
  communities = list
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The joined communities with a picture, or none until the sidebar's list arrives. */
export function useCommunityIcons(): ScopeCommunity[] {
  return useSyncExternalStore(
    subscribe,
    () => communities,
    () => NONE,
  )
}
