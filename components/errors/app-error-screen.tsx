import { Button, ButtonLink } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'

import styles from './app-error-screen.module.css'

/** The signed-in shell's error page (`app/(app)/error.tsx`). */
export function AppErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState
      action={
        <div className={styles.actions}>
          <Button onClick={onRetry}>Try again</Button>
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
