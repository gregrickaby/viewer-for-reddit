import type { Metadata } from 'next'
import { Suspense } from 'react'

import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { Tabs } from '@/components/design/ui/tabs'
import { ListingFeedSkeleton } from '@/components/feed/listing-feed'
import styles from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { SavedSection } from '@/components/feed/saved-list'
import { FeedError } from '@/components/islands/feed-error'
import { ViewMenu } from '@/components/islands/view-menu'
import { PageTransition } from '@/components/motion/transitions'
import { getSettings } from '@/lib/settings'
import { href, pick, SAVED_TYPES, type SavedType } from '@/lib/url-state'

export const metadata: Metadata = { title: 'Saved' }

const LABELS: Record<SavedType, string> = { all: 'All', links: 'Posts', comments: 'Comments' }
const BASE = '/saved'

async function SavedBody({ searchParams }: Pick<PageProps<'/saved'>, 'searchParams'>) {
  const params = await searchParams
  const type = pick(SAVED_TYPES, params.type)
  const { feedView } = await getSettings()

  return (
    <>
      <div className={styles.toolbar}>
        <Tabs
          label="Saved item types"
          tabs={SAVED_TYPES.map((value) => ({
            href: href(BASE, { type: value === 'all' ? null : value }),
            label: LABELS[value],
            current: value === type,
          }))}
        />
      </div>
      <div className={styles.toolbar}>
        <ViewMenu current={feedView} />
      </div>
      <Suspense fallback={<FeedSkeleton view={feedView} />}>
        <SavedSection searchParams={searchParams} />
      </Suspense>
    </>
  )
}

export default function SavedPage({ searchParams }: PageProps<'/saved'>) {
  return (
    <PageTransition>
      <div className={styles.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle title="Saved" />
        <FeedError title="Couldn't load your saved items">
          <Suspense fallback={<ListingFeedSkeleton />}>
            <SavedBody searchParams={searchParams} />
          </Suspense>
        </FeedError>
      </div>
    </PageTransition>
  )
}
