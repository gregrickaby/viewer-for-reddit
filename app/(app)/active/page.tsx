import type { Metadata } from 'next'
import { Suspense } from 'react'

import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { ActiveSection } from '@/components/feed/active-section'
import { ListingFeedSkeleton } from '@/components/feed/listing-feed'
import styles from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { FeedError } from '@/components/islands/feed-error'
import { ViewMenu } from '@/components/islands/view-menu'
import { ContentReveal, PageTransition } from '@/components/motion/transitions'
import { getSettings } from '@/lib/settings'

export const metadata: Metadata = { title: 'Active threads' }

async function ActiveBody() {
  const { feedView } = await getSettings()

  return (
    <>
      <div className={styles.toolbar}>
        <ViewMenu current={feedView} />
      </div>
      <Suspense fallback={<FeedSkeleton view={feedView} />}>
        <ContentReveal contentKey="active">
          <ActiveSection />
        </ContentReveal>
      </Suspense>
    </>
  )
}

export default function ActivePage() {
  return (
    <PageTransition>
      <div className={styles.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle
          description="The busiest game, match, and daily threads of the last 12 hours. Open one and sort by New to see comments as they arrive."
          title="Active threads"
        />
        <FeedError title="Couldn't load active threads">
          <Suspense fallback={<ListingFeedSkeleton />}>
            <ActiveBody />
          </Suspense>
        </FeedError>
      </div>
    </PageTransition>
  )
}
