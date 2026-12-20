import type { Metadata } from 'next'
import { Suspense } from 'react'

import styles from '@/app/(app)/feed-page.module.css'
import { ActiveSection } from '@/components/feed/active-section'
import { FeedSkeleton } from '@/components/feed/feed-skeleton'
import { SectionError } from '@/components/islands/section-error'
import { PageTransition, Reveal, SkeletonExit } from '@/components/motion/transitions'
import { BackLink } from '@/components/ui/back-link'

export const metadata: Metadata = { title: 'Active threads' }

export default function ActivePage() {
  return (
    <PageTransition>
      <div className={styles.page}>
        <BackLink href="/home">Home</BackLink>
        <div>
          <h1 className={styles.title}>Active threads</h1>
          <p className={styles.subtitle}>
            The busiest game, match, and daily threads of the last 12 hours. Sorted by new, a thread
            updates as comments arrive.
          </p>
        </div>
        <SectionError title="Couldn't load active threads">
          <Suspense
            fallback={
              <SkeletonExit>
                <FeedSkeleton />
              </SkeletonExit>
            }
          >
            <Reveal>
              <ActiveSection />
            </Reveal>
          </Suspense>
        </SectionError>
      </div>
    </PageTransition>
  )
}
