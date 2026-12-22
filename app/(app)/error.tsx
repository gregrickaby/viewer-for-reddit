'use client'

import { useEffect } from 'react'
import { addNextjsError } from '@datadog/browser-rum-nextjs'

import { Button, ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'

import styles from './status-page.module.css'

/** The route-level fallback behind every `FeedError`. */
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  useEffect(() => addNextjsError(error), [error])

  return (
    <EmptyState
      action={
        <div className={styles.actions}>
          <Button onClick={() => retry()}>Try again</Button>
          <ButtonLink href="/home" transitionTypes={['nav-back']} variant="secondary">
            Home
          </ButtonLink>
        </div>
      }
      alert
      headingLevel={1}
      title="Something went wrong"
    >
      Reddit may be busy or rate-limiting us.
    </EmptyState>
  )
}
