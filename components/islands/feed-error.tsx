'use client'

import { catchError, type ErrorInfo } from 'next/error'
import { useEffect } from 'react'
import { addNextjsError } from '@datadog/browser-rum-nextjs'

import { Button } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'

/**
 * A feed-level error boundary: one failing section doesn't blank the page, and `retry()`
 * re-fetches just that section. Server error messages are redacted in production, so the copy
 * is generic.
 *
 * @summary the error boundary around a feed section
 */
function FeedErrorFallback({ title }: { title: string }, { error, retry }: ErrorInfo) {
  useEffect(() => {
    if (error instanceof Error) addNextjsError(error)
  }, [error])

  return (
    <EmptyState
      action={
        <Button onClick={() => retry()} size="sm">
          Try again
        </Button>
      }
      alert
      title={title}
    >
      Reddit may be busy or rate-limiting us.
    </EmptyState>
  )
}

/** Catches a failed read in the section it wraps, so the rest of the page stays. */
export const FeedError = catchError(FeedErrorFallback)
