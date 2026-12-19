import { Suspense } from 'react'

import { PageTransition } from '@/components/motion/transitions'
import { getUsername } from '@/lib/auth/session'
import { LISTING_SORTS } from '@/lib/url-state'

import { ListingFeed, ListingFeedSkeleton, ListingTitle } from './listing-feed'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

interface MultiFeedProps {
  multi: Promise<string>
  /** `null` for `/m/[multi]`: the viewer's own multi. */
  owner: Promise<string> | null
  searchParams: SearchParams
}

async function MultiFeed({ multi, owner, searchParams }: MultiFeedProps) {
  const [name, ownerName] = await Promise.all([multi, owner ?? getUsername()])
  if (!ownerName) return null

  return (
    <ListingFeed
      base={owner ? `/user/${ownerName}/m/${name}` : `/m/${name}`}
      errorTitle="Couldn't load this custom feed"
      header={<ListingTitle owner={owner ? ownerName : undefined} title={`m/${name}`} />}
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
      <Suspense fallback={<ListingFeedSkeleton owned={props.owner !== null} titled />}>
        <MultiFeed {...props} />
      </Suspense>
    </PageTransition>
  )
}
