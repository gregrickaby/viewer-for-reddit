'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

import { Button } from '@/components/design/ui/button'

/**
 * Re-renders the page's server components, so a list that Reddit refused for a moment is asked
 * for again. While `waiting`, it keeps focus and does nothing.
 *
 * @summary the retry button under a server-drawn message
 */
export function RetryButton({ waiting = false }: { waiting?: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <Button
      aria-disabled={pending || waiting || undefined}
      data-waiting={waiting || undefined}
      onClick={() => {
        // `aria-disabled` leaves the button pressable, and each press would ask Reddit again.
        if (pending || waiting) return
        startTransition(() => router.refresh())
      }}
      size="sm"
    >
      Try again
    </Button>
  )
}
