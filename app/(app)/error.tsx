'use client'

import { useEffect } from 'react'
import { addNextjsError } from '@datadog/browser-rum-nextjs'

import { AppErrorScreen } from '@/components/errors/app-error-screen'
import { useReloadOnReturn } from '@/components/islands/hooks/use-reload-on-return'

/** The route-level fallback behind every `FeedError`. */
export default function AppError({
  error,
  reset,
  retry,
}: {
  error: Error & { digest?: string }
  reset?: () => void
  retry: () => void
}) {
  useReloadOnReturn(error instanceof Error ? error : null, { reset })
  useEffect(() => addNextjsError(error), [error])

  return <AppErrorScreen onRetry={() => retry()} />
}
