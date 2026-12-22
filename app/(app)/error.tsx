'use client'

import { useEffect } from 'react'
import { addNextjsError } from '@datadog/browser-rum-nextjs'

import { AppErrorScreen } from '@/components/errors/app-error-screen'

/** The route-level fallback behind every `FeedError`. */
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => addNextjsError(error), [error])

  return <AppErrorScreen onRetry={() => retry()} />
}
