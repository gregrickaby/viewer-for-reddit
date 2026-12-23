'use client'

import { catchError, type ErrorInfo } from 'next/error'
import { useEffect } from 'react'
import { addNextjsError } from '@datadog/browser-rum-nextjs'

import { SectionError } from '@/components/errors/section-error'
import { useReloadOnReturn } from '@/components/islands/hooks/use-reload-on-return'

/**
 * A feed-level error boundary: one failing section doesn't blank the page, and `retry()`
 * re-fetches just that section. Server error messages are redacted in production, so the copy
 * is generic.
 *
 * @summary the error boundary around a feed section
 */
function FeedErrorFallback(
  { headingLevel, title }: { headingLevel?: 1; title: string },
  { error, reset, retry }: ErrorInfo,
) {
  useReloadOnReturn(error instanceof Error ? error : null, { reset })
  useEffect(() => {
    if (error instanceof Error) addNextjsError(error)
  }, [error])

  return <SectionError headingLevel={headingLevel} onRetry={() => retry()} title={title} />
}

/** Catches a failed read in the section it wraps, so the rest of the page stays. */
export const FeedError = catchError(FeedErrorFallback)
