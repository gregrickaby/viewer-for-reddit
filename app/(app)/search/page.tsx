import type { Metadata } from 'next'
import { Suspense } from 'react'

import styles from '@/app/(app)/search/search-page.module.css'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { Breadcrumb } from '@/components/design/shell/breadcrumb'
import { FeedError } from '@/components/islands/feed-error'
import { PageTransition } from '@/components/motion/transitions'
import { SearchResults } from '@/components/search/search-results'
export const metadata: Metadata = { title: 'Search' }

export default function SearchPage({ searchParams }: PageProps<'/search'>) {
  return (
    <PageTransition>
      <div className={styles.page}>
        <div className={styles.back}>
          <Breadcrumb href="/home">Home</Breadcrumb>
        </div>
        <h1 className="visually-hidden">Search</h1>
        <FeedError title="Couldn't search Reddit">
          <Suspense fallback={<FeedSkeleton />}>
            <SearchResults searchParams={searchParams} />
          </Suspense>
        </FeedError>
      </div>
    </PageTransition>
  )
}
