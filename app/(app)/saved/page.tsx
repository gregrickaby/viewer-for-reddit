import type { Metadata } from 'next'
import { Suspense } from 'react'

import { EmptyState } from '@/components/design/empty-state'
import { FeedMore } from '@/components/design/feed-more'
import { FeedSkeleton } from '@/components/design/feed-skeleton'
import { Tabs } from '@/components/design/tabs'
import { ActivityList } from '@/components/feed/activity-list'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { ListingBackLink, ListingFeedSkeleton, ListingTitle } from '@/components/feed/listing-feed'
import styles from '@/components/feed/listing-feed.module.css'
import { DesignViewMenu } from '@/components/islands/design-view-menu'
import { FeedError } from '@/components/islands/feed-error'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { ContentReveal, PageTransition } from '@/components/motion/transitions'
import { getSaved } from '@/lib/reddit/people'
import { handleReadError } from '@/lib/reddit/read-errors'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import {
  feedKey,
  href,
  nextHref,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  pick,
  prevHref,
  SAVED_TYPES,
  type SavedType,
} from '@/lib/url-state'
import type { ListItem, Page } from '@/lib/view-models'

export const metadata: Metadata = { title: 'Saved' }

const LABELS: Record<SavedType, string> = { all: 'All', links: 'Posts', comments: 'Comments' }
/** Saved items have no sort; this only fills `FeedQuery`. */
const SORTS = ['new'] as const
const BASE = '/saved'

function fullnameOf(item: ListItem): string {
  return item.kind === 'post' ? item.post.fullname : item.comment.fullname
}

async function SavedSection({ searchParams }: Pick<PageProps<'/saved'>, 'searchParams'>) {
  const params = await searchParams
  const type = pick(SAVED_TYPES, params.type)
  const query = parseFeedQuery(params, SORTS)
  const extra = { type: type === 'all' ? null : type }

  let page: Page<ListItem>
  try {
    page = await getSaved(type, query)
  } catch (error) {
    return <ForbiddenPanel reason={handleReadError(error)} />
  }
  const [{ blurNsfw, feedView }, now] = await Promise.all([getSettings(), requestTime()])

  const first = page.items[0]
  const key = `${type}:${feedKey(query)}`
  const offset = pageOffset(query)
  // An empty page with a cursor has no item to anchor Previous to, so it goes back to the start.
  const previous =
    offset === 0
      ? null
      : first
        ? prevHref(BASE, query, fullnameOf(first), 'new', extra)
        : prevHref(BASE, { ...query, after: null, before: null, count: 0 }, '', 'new', extra)

  const nav = (
    <nav aria-label="Pages" className={styles.pages}>
      {previous ? (
        <a className={styles.pageLink} href={previous} rel="prev">
          ← Previous
        </a>
      ) : (
        <span />
      )}
      {page.after ? (
        // The island loads the next page; this link is for readers without JavaScript.
        <noscript>
          <a
            className={styles.pageLink}
            href={nextHref(BASE, query, page.after, 'new', extra)}
            rel="next"
          >
            Next →
          </a>
        </noscript>
      ) : null}
    </nav>
  )

  if (!first && !page.after) {
    return (
      <>
        <div data-feed-empty>
          <EmptyState title="Nothing saved yet">
            Save posts and comments to find them here.
          </EmptyState>
        </div>
        {previous ? nav : null}
      </>
    )
  }

  return (
    <>
      <section aria-label="Saved items" className={styles.feed}>
        <ContentReveal contentKey={key}>
          <ActivityList
            blurNsfw={blurNsfw}
            empty={{
              title: 'Nothing saved yet',
              detail: 'Save posts and comments to find them here.',
            }}
            items={page.items}
            now={now}
            view={feedView}
          />
        </ContentReveal>
        {page.after ? (
          <InfiniteFeed
            // Appended pages are rendered once and held in client state, so a changed blur or
            // view setting has to restart them.
            base={BASE}
            defaultSort="new"
            extra={extra}
            key={`${key}:${blurNsfw}:${feedView}`}
            request={{
              source: { type: 'saved', filter: type },
              sort: query.sort,
              t: query.t,
              after: page.after,
              count: offset + PAGE_SIZE,
              showSubreddit: true,
            }}
          />
        ) : (
          <FeedMore state="end" />
        )}
      </section>
      {previous ? nav : page.after ? <noscript>{nav}</noscript> : null}
    </>
  )
}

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
        <DesignViewMenu current={feedView} />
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
