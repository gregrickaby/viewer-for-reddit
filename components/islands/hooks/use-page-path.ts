'use client'

import { usePathname } from 'next/navigation'
import { useSyncExternalStore } from 'react'

/** The address the browser loaded this document from, read once before any client navigation. */
function readDocumentPath(): string | null {
  if (typeof document === 'undefined') return null
  const [entry] = performance.getEntriesByType('navigation')
  return entry ? new URL(entry.name).pathname : null
}

const DOCUMENT_PATH = readDocumentPath()

function subscribe(): () => void {
  return () => {}
}

/**
 * The page's address, for markup that depends on it and is also in the server's HTML. React
 * hydrates a Suspense boundary when its streamed HTML arrives, which can be after a client
 * navigation, so `usePathname()` can already name the next page while the HTML names the one the
 * server rendered. Hydration reads the address the document loaded from, which is the server's,
 * and the next render reads the router's.
 */
export function usePagePath(): string {
  const pathname = usePathname()
  return useSyncExternalStore(
    subscribe,
    () => pathname,
    () => DOCUMENT_PATH ?? pathname,
  )
}
