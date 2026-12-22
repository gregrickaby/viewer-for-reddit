'use client'

import { useSyncExternalStore } from 'react'

/** Hydration happens once, so there's nothing to listen for. */
function subscribe() {
  return () => {}
}

/** False while the server HTML is made and while the page hydrates, true after. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  )
}
