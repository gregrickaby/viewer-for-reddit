import type { Metadata } from 'next'
import { Suspense } from 'react'

import { CommunitiesHeader } from '@/components/design/feed/custom-feed-header'
import { PageColumns } from '@/components/design/shell/page-columns'
import { ListingFeed, ListingFeedSkeleton } from '@/components/feed/listing-feed'
import { ListingBackLink } from '@/components/feed/listing-heading'
import { CommunityColumns } from '@/components/islands/community-columns'
import { FeedError } from '@/components/islands/feed-error'
import { Reveal, PageTransition, SkeletonExit } from '@/components/motion/transitions'
import { SubredditHeader, SubredditHeaderSkeleton } from '@/components/subreddit/subreddit-header'
import { SubredditSidebar } from '@/components/subreddit/subreddit-sidebar'
import { communityTitle, isJoinedAddress } from '@/lib/community-address'
import { isPseudoSubreddit } from '@/lib/feed/feed-source'
import { addressName } from '@/lib/format'
import { joinedSubreddits, memberDisplay } from '@/lib/reddit/names'
import { getSubreddit } from '@/lib/reddit/reads'
import { LISTING_SORTS } from '@/lib/url-state'
import type { SubredditView } from '@/lib/view-models'

export async function generateMetadata({ params }: PageProps<'/r/[subreddit]'>): Promise<Metadata> {
  const { subreddit } = await params
  return { title: communityTitle(addressName(subreddit)) }
}

/** The back link and the community's header, above its sort row and posts. */
function CommunityTop({
  details,
  params,
}: Pick<PageProps<'/r/[subreddit]'>, 'params'> & { details: Promise<SubredditView> }) {
  return (
    <>
      <ListingBackLink href="/home">Home</ListingBackLink>
      <FeedError title="Couldn't load this community">
        <Suspense
          fallback={
            <SkeletonExit>
              <SubredditHeaderSkeleton />
            </SkeletonExit>
          }
        >
          <Reveal>
            <SubredditHeader details={details} params={params} />
          </Reveal>
        </Suspense>
      </FeedError>
    </>
  )
}

/**
 * Several communities read together: the combined posts under a heading that names each one.
 * It makes no call for the communities themselves, so there is no side panel, rules or Join.
 * An address with a bad part has no names to link, and its read fails as not found.
 */
function JoinedRoute({
  address,
  names,
  searchParams,
}: Pick<PageProps<'/r/[subreddit]'>, 'searchParams'> & {
  address: string
  names: string[] | null
}) {
  const name = names ? names.join('+') : address
  return (
    <ListingFeed
      base={`/r/${name}`}
      errorTitle="Couldn't load posts"
      header={
        <>
          <ListingBackLink href="/home">Home</ListingBackLink>
          {names ? (
            <CommunitiesHeader
              communities={names.map((community) => ({
                name: community,
                ...memberDisplay(community),
              }))}
            />
          ) : (
            <h1 className="visually-hidden">Communities</h1>
          )}
        </>
      }
      idPrefix="listing"
      searchParams={searchParams}
      sorts={LISTING_SORTS}
      source={{ type: 'subreddit', name }}
    />
  )
}

/**
 * Every Reddit feed draws as the Home feed: Popular and All under a hidden heading, a community
 * under its header with its sidebar beside it.
 */
async function SubredditRoute(props: PageProps<'/r/[subreddit]'>) {
  const { subreddit } = await props.params
  const address = addressName(subreddit)
  if (isJoinedAddress(address)) {
    return (
      <JoinedRoute
        address={address}
        names={joinedSubreddits(address)}
        searchParams={props.searchParams}
      />
    )
  }

  const pseudo = isPseudoSubreddit(address)
  const name = pseudo ? address.toLowerCase() : address
  // Read once, for the header, the sort menus and the sidebar. Each handles its own failure.
  const details = pseudo ? undefined : getSubreddit(name)
  details?.catch(() => {})

  const feed = (
    <ListingFeed
      base={`/r/${name}`}
      details={details}
      errorTitle={pseudo ? `Couldn't load r/${name}` : "Couldn't load posts"}
      header={
        details ? (
          <CommunityTop details={details} params={props.params} />
        ) : (
          <h1 className="visually-hidden">r/{name}</h1>
        )
      }
      idPrefix="listing"
      searchParams={props.searchParams}
      sorts={LISTING_SORTS}
      source={{ type: 'subreddit', name }}
    />
  )
  if (pseudo) return feed
  return (
    <PageColumns
      sidebar={
        <SubredditSidebar
          details={details}
          params={props.params}
          searchParams={props.searchParams}
        />
      }
    >
      {feed}
    </PageColumns>
  )
}

/**
 * The route can't tell a community from Popular or All until its name arrives, so what it waits
 * behind is the toolbar and posts both have, and the community's header appears with its name.
 * In the browser, which knows the address, a community's placeholder keeps the sidebar's column.
 */
export default function SubredditPage(props: PageProps<'/r/[subreddit]'>) {
  return (
    <PageTransition>
      <Suspense
        fallback={
          <Suspense fallback={<ListingFeedSkeleton />}>
            <CommunityColumns>
              <ListingFeedSkeleton />
            </CommunityColumns>
          </Suspense>
        }
      >
        <SubredditRoute {...props} />
      </Suspense>
    </PageTransition>
  )
}
