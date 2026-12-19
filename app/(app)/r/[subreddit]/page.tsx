import type { Metadata } from 'next'
import { Suspense } from 'react'

import styles from '@/app/(app)/feed-page.module.css'
import { FeedSection, FeedSkeleton } from '@/components/feed/feed-section'
import { ListingFeed } from '@/components/feed/listing-feed'
import { SectionError } from '@/components/islands/section-error'
import { PageTransition, Reveal, SkeletonExit } from '@/components/motion/transitions'
import { SubredditHeader, SubredditHeaderSkeleton } from '@/components/subreddit/subreddit-header'
import { BackLink } from '@/components/ui/back-link'
import { isPseudoSubreddit } from '@/lib/feed-source'
import { LISTING_SORTS } from '@/lib/url-state'

export async function generateMetadata({ params }: PageProps<'/r/[subreddit]'>): Promise<Metadata> {
  const { subreddit } = await params
  return { title: `r/${isPseudoSubreddit(subreddit) ? subreddit.toLowerCase() : subreddit}` }
}

async function SubredditFeed({
  params,
  searchParams,
}: Pick<PageProps<'/r/[subreddit]'>, 'params' | 'searchParams'>) {
  const { subreddit } = await params
  return (
    <FeedSection
      base={`/r/${subreddit}`}
      searchParams={searchParams}
      sorts={LISTING_SORTS}
      source={{ type: 'subreddit', name: subreddit }}
    />
  )
}

function CommunityPage({ params, searchParams }: PageProps<'/r/[subreddit]'>) {
  return (
    <div className={styles.page}>
      <BackLink href="/home">Home</BackLink>
      <SectionError title="Couldn't load this community">
        <Suspense
          fallback={
            <SkeletonExit>
              <SubredditHeaderSkeleton />
            </SkeletonExit>
          }
        >
          <Reveal>
            <SubredditHeader params={params} />
          </Reveal>
        </Suspense>
      </SectionError>
      <SectionError title="Couldn't load posts">
        <Suspense
          fallback={
            <SkeletonExit>
              <FeedSkeleton />
            </SkeletonExit>
          }
        >
          <Reveal>
            <SubredditFeed params={params} searchParams={searchParams} />
          </Reveal>
        </Suspense>
      </SectionError>
    </div>
  )
}

/** Popular and All draw as the Home feed; every other community keeps its own page. */
async function SubredditRoute(props: PageProps<'/r/[subreddit]'>) {
  const { subreddit } = await props.params
  if (!isPseudoSubreddit(subreddit)) return <CommunityPage {...props} />

  const name = subreddit.toLowerCase()
  return (
    <ListingFeed
      base={`/r/${name}`}
      errorTitle={`Couldn't load r/${name}`}
      header={<h1 className="visually-hidden">r/{name}</h1>}
      idPrefix="listing"
      searchParams={props.searchParams}
      sorts={LISTING_SORTS}
      source={{ type: 'subreddit', name }}
    />
  )
}

export default function SubredditPage(props: PageProps<'/r/[subreddit]'>) {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <div className={styles.page}>
            <BackLink href="/home">Home</BackLink>
            <SubredditHeaderSkeleton />
            <FeedSkeleton />
          </div>
        }
      >
        <SubredditRoute {...props} />
      </Suspense>
    </PageTransition>
  )
}
