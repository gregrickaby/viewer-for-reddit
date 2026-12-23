import { Suspense } from 'react'

import {
  CustomFeedHeader,
  CustomFeedHeaderSkeleton,
} from '@/components/design/feed/custom-feed-header'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { ButtonLink } from '@/components/design/ui/button'
import { PageTransition, Reveal, SkeletonExit } from '@/components/motion/transitions'
import { getUsername } from '@/lib/auth/session'
import { memberCountLabel } from '@/lib/reddit/member-count'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getMyMultis } from '@/lib/reddit/reads'
import { getSettings } from '@/lib/settings'
import { LISTING_SORTS } from '@/lib/url-state'

import { ListingFeed } from './listing-feed'
import styles from './listing-feed.module.css'
import { ListingTitle } from './listing-heading'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

interface MultiFeedProps {
  multi: Promise<string>
  /** `null` for `/m/[multi]`: the viewer's own multi. */
  owner: Promise<string> | null
  searchParams: SearchParams
}

/**
 * The feed's own details come from the viewer's list of custom feeds, which the shell has
 * already asked for, so the header adds no call of its own on a full page load. A feed that
 * isn't in it (someone else's public feed) is named from its address.
 */
async function MultiHeader({
  name,
  ownerName,
  own,
}: {
  name: string
  ownerName: string
  own: boolean
}) {
  const all = await optionalRead('multi-header', getMyMultis, undefined)
  const found = all?.find(
    (multi) =>
      multi.name.toLowerCase() === name.toLowerCase() &&
      multi.owner.toLowerCase() === ownerName.toLowerCase(),
  )
  if (!found)
    return <ListingTitle compact owner={own ? undefined : ownerName} title={`m/${name}`} />

  const blurred = found.nsfw && (await getSettings()).blurNsfw

  return (
    <CustomFeedHeader
      actions={
        found.canEdit ? (
          <ButtonLink href={`/multis/${found.name}`} variant="secondary">
            Edit
          </ButtonLink>
        ) : undefined
      }
      blurred={blurred}
      icon={found.icon}
      memberCount={memberCountLabel(found.subreddits)}
      name={found.displayName}
      owner={{ name: found.owner, href: `/user/${found.owner}` }}
    />
  )
}

function MultiFeedSkeleton() {
  return (
    <div className={styles.page}>
      <CustomFeedHeaderSkeleton />
      <div aria-hidden="true" className={styles.toolbar}>
        <span className={`skeleton ${styles.toolbarSkeleton}`} />
      </div>
      <FeedSkeleton />
    </div>
  )
}

async function MultiFeed({ multi, owner, searchParams }: MultiFeedProps) {
  const [name, ownerName] = await Promise.all([multi, owner ?? getUsername()])
  if (!ownerName) return null

  return (
    <ListingFeed
      base={owner ? `/user/${ownerName}/m/${name}` : `/m/${name}`}
      errorTitle="Couldn't load this custom feed"
      header={
        <Suspense
          fallback={
            <SkeletonExit>
              <CustomFeedHeaderSkeleton />
            </SkeletonExit>
          }
        >
          <Reveal>
            <MultiHeader name={name} own={owner === null} ownerName={ownerName} />
          </Reveal>
        </Suspense>
      }
      idPrefix="multi"
      searchParams={searchParams}
      sorts={LISTING_SORTS}
      source={{ type: 'multi', owner: ownerName, name }}
    />
  )
}

/** The page body shared by `/m/[multi]` and `/user/[username]/m/[multi]`. */
export function MultiFeedPage(props: MultiFeedProps) {
  return (
    <PageTransition>
      <Suspense fallback={<MultiFeedSkeleton />}>
        <MultiFeed {...props} />
      </Suspense>
    </PageTransition>
  )
}
