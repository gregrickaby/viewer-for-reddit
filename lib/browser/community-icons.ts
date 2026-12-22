'use client'

import { useSyncExternalStore } from 'react'

import type { ScopeCommunity } from '@/lib/community-scope'

import { createListeners } from './listeners'

/*
 * The joined communities' pictures, handed from the sidebar's list to the search box's chip in
 * the browser, so the chip makes no read of its own. They are two islands with no shared parent.
 */

const NONE: ScopeCommunity[] = []
let communities = NONE
const listeners = createListeners()

export function setCommunityIcons(list: ScopeCommunity[]): void {
  communities = list
  listeners.notify()
}

/** The joined communities with a picture, or none until the sidebar's list arrives. */
export function useCommunityIcons(): ScopeCommunity[] {
  return useSyncExternalStore(
    listeners.subscribe,
    () => communities,
    () => NONE,
  )
}
