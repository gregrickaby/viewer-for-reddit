import type { Metadata } from 'next'
import { Suspense } from 'react'

import { ListRowSkeleton } from '@/components/design/ui/list-row-skeleton'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { FeedError } from '@/components/islands/feed-error'
import { PageTransition } from '@/components/motion/transitions'
import { PhoneLinks } from '@/components/shell/phone-links'
import { SubscriptionSection } from '@/components/subscriptions/subscription-section'

import styles from './page.module.css'

export const metadata: Metadata = { title: 'Subscriptions' }

export default function SubscriptionsPage({ searchParams }: PageProps<'/subreddits'>) {
  return (
    <PageTransition>
      <div className={styles.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle title="Subscriptions" />
        <PhoneLinks />
        <FeedError title="Couldn't load your subscriptions">
          <Suspense
            fallback={
              <>
                <div aria-hidden="true" className={styles.toolbar}>
                  <span className={`skeleton ${styles.toolbarSkeleton}`} />
                </div>
                <ListRowSkeleton />
              </>
            }
          >
            <SubscriptionSection searchParams={searchParams} />
          </Suspense>
        </FeedError>
      </div>
    </PageTransition>
  )
}
