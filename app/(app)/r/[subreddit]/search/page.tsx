import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import styles from '@/app/(app)/search/search-page.module.css'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { Breadcrumb } from '@/components/design/shell/breadcrumb'
import { FeedError } from '@/components/islands/feed-error'
import { PageTransition } from '@/components/motion/transitions'
import { SearchResults } from '@/components/search/search-results'
import { addressName } from '@/lib/community-address'
import { communityName, communityPath } from '@/lib/format'
import { isSubredditName } from '@/lib/reddit/names'

type Props = PageProps<'/r/[subreddit]/search'>

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { subreddit } = await params
  return { title: `Search in ${communityName(addressName(subreddit))}` }
}

/** The back link and the results, once the name is known to be a community's. */
async function CommunitySearch({ params, searchParams }: Props) {
  const name = addressName((await params).subreddit)
  if (!isSubredditName(name)) notFound()
  return (
    <>
      <div className={styles.back}>
        <Breadcrumb href={communityPath(name)}>{communityName(name)}</Breadcrumb>
      </div>
      <h1 className="visually-hidden">Search {communityName(name)}</h1>
      <SearchResults community={name} searchParams={searchParams} />
    </>
  )
}

/** reddit.com's address for a search in one community, so its links work here too. */
export default function CommunitySearchPage(props: Props) {
  return (
    <PageTransition>
      <div className={styles.page}>
        <FeedError title="Couldn't search this community">
          <Suspense fallback={<FeedSkeleton />}>
            <CommunitySearch {...props} />
          </Suspense>
        </FeedError>
      </div>
    </PageTransition>
  )
}
