'use client'

import { useEffect, useEffectEvent, useRef } from 'react'

import { useUnderPost } from '@/components/islands/post-open'

/**
 * Calls `onReturn` when a post opened over the page closes. The page under it stays mounted, so
 * nothing else says the reader is back. Never calls inside the post itself.
 *
 * @summary runs when a post over the page closes
 */
export function useReturnFromPost(onReturn: () => void) {
  const under = useUnderPost()
  const wasUnder = useRef(false)
  const run = useEffectEvent(onReturn)

  // A page hidden under its post mounts its effects again when shown, which is an arrival.
  useEffect(
    () => () => {
      wasUnder.current = false
    },
    [],
  )
  useEffect(() => {
    if (wasUnder.current && !under) run()
    wasUnder.current = under
  }, [under])
}
