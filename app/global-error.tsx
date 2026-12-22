'use client'

import { useEffect } from 'react'
import { addNextjsError } from '@datadog/browser-rum-nextjs'

import { GlobalErrorScreen } from '@/components/site/global-error-screen'

/**
 * The last-resort error page: it replaces the root layout, so it brings its own
 * <html> and styles, following the OS color scheme.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => addNextjsError(error), [error])

  return (
    <html lang="en" style={{ colorScheme: 'light dark' }}>
      <body>
        <title>Something went wrong · Reddit Viewer</title>
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <GlobalErrorScreen onRetry={() => retry()} />
      </body>
    </html>
  )
}
