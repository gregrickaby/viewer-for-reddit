import type { Metadata } from 'next'
import { Suspense } from 'react'

import { LiveSkeleton } from '@/components/design/live/live-skeleton'
import styles from '@/components/feed/listing-feed.module.css'
import { ListingBackLink } from '@/components/feed/listing-heading'
import { FeedError } from '@/components/islands/feed-error'
import { LiveSection } from '@/components/live/live-section'
import { PageTransition, Reveal, SkeletonExit } from '@/components/motion/transitions'

type Props = PageProps<'/live/[id]'>

export const metadata: Metadata = { title: 'Live thread' }

export default function LivePage({ params, searchParams }: Props) {
  return (
    <PageTransition>
      <div className={styles.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <FeedError title="Couldn't load this live thread">
          <Suspense
            fallback={
              <SkeletonExit>
                <LiveSkeleton />
              </SkeletonExit>
            }
          >
            <Reveal>
              <LiveSection params={params} searchParams={searchParams} />
            </Reveal>
          </Suspense>
        </FeedError>
      </div>
    </PageTransition>
  )
}
