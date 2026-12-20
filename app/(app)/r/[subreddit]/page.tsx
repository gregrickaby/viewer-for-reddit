import type { Metadata } from 'next'
import { Suspense } from 'react'

import { ListingBackLink, ListingFeed, ListingFeedSkeleton } from '@/components/feed/listing-feed'
import { SectionError } from '@/components/islands/section-error'
import { Reveal, PageTransition, SkeletonExit } from '@/components/motion/transitions'
import { SubredditHeader, SubredditHeaderSkeleton } from '@/components/subreddit/subreddit-header'
import { isPseudoSubreddit } from '@/lib/feed-source'
import { LISTING_SORTS } from '@/lib/url-state'

export async function generateMetadata({ params }: PageProps<'/r/[subreddit]'>): Promise<Metadata> {
  const { subreddit } = await params
  return { title: `r/${isPseudoSubreddit(subreddit) ? subreddit.toLowerCase() : subreddit}` }
}

/** The back link and the community's header, above its sort row and posts. */
function CommunityTop({ params }: Pick<PageProps<'/r/[subreddit]'>, 'params'>) {
  return (
    <>
      <ListingBackLink href="/home">Home</ListingBackLink>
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
    </>
  )
}

/** Every Reddit feed draws as the Home feed: Popular and All under a hidden heading, a community under its header. */
async function SubredditRoute(props: PageProps<'/r/[subreddit]'>) {
  const { subreddit } = await props.params
  const pseudo = isPseudoSubreddit(subreddit)
  const name = pseudo ? subreddit.toLowerCase() : subreddit

  return (
    <ListingFeed
      base={`/r/${name}`}
      errorTitle={pseudo ? `Couldn't load r/${name}` : "Couldn't load posts"}
      header={
        pseudo ? (
          <h1 className="visually-hidden">r/{name}</h1>
        ) : (
          <CommunityTop params={props.params} />
        )
      }
      idPrefix="listing"
      searchParams={props.searchParams}
      sorts={LISTING_SORTS}
      source={{ type: 'subreddit', name }}
    />
  )
}

/**
 * The route can't tell a community from Popular or All until its name arrives, so what it waits
 * behind is the toolbar and posts both have, and the community's header appears with its name.
 */
export default function SubredditPage(props: PageProps<'/r/[subreddit]'>) {
  return (
    <PageTransition>
      <Suspense fallback={<ListingFeedSkeleton />}>
        <SubredditRoute {...props} />
      </Suspense>
    </PageTransition>
  )
}
