'use client'

import { useRouter } from 'next/navigation'
import { startTransition, useEffect, useEffectEvent } from 'react'

const seen = new WeakSet<object>()
let refreshing = false

/**
 * Asks for the page again when the reader comes back to an error they already saw. `shown`
 * identifies what was drawn: the same object comes back with a kept page, and a new server
 * render brings a new one. A rate limit waits until `endsAt`, and `reset` lifts the boundary
 * that drew it.
 *
 * @summary asks for the page again on returning to a shown error
 */
export function useReloadOnReturn(
  shown: object | null,
  options?: { endsAt?: number; reset?: () => void },
) {
  const router = useRouter()
  const check = useEffectEvent((shown: object) => {
    const { endsAt, reset } = options ?? {}
    if (seen.has(shown) && (endsAt === undefined || Date.now() >= endsAt)) {
      seen.delete(shown)
      startTransition(() => {
        if (!refreshing) {
          refreshing = true
          router.refresh()
          setTimeout(() => {
            refreshing = false
          }, 0)
        }
        reset?.()
      })
    }
  })

  useEffect(() => {
    if (shown === null) return
    check(shown)
    const timer = setTimeout(() => seen.add(shown), 0)
    return () => clearTimeout(timer)
  }, [shown])
}
