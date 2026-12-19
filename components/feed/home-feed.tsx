import { Suspense } from 'react'

import { SortMenu, type SortOption } from '@/components/design/dropdown-menu'
import { EmptyState } from '@/components/design/empty-state'
import { FeedMore } from '@/components/design/feed-more'
import { FeedSkeleton } from '@/components/design/feed-skeleton'
import { DesignViewMenu } from '@/components/islands/design-view-menu'
import { FeedError } from '@/components/islands/feed-error'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { SORT_LABELS, TIME_RANGE_LABELS } from '@/lib/design-sorts'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getFeed } from '@/lib/reddit/reads'
import { requestTime } from '@/lib/request-time'
import { getSettings, type FeedView } from '@/lib/settings'
import {
  feedKey,
  HOME_SORTS,
  nextHref,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  prevHref,
  sortHref,
  TIME_RANGES,
  usesTimeRange,
  type FeedQuery,
} from '@/lib/url-state'
import type { Page, PostView } from '@/lib/view-models'

import { ForbiddenPanel } from './forbidden-panel'
import styles from './home-feed.module.css'
import { HomePosts } from './home-posts'
import posts from './home-posts.module.css'

const DEFAULT_SORT = HOME_SORTS[0]

export interface HomeFeedProps {
  /** The route the sorts and cursors link to: `/home`. */
  base: string
  /** Starts the ids of the two sort menus' panels, which must be unique on the page. */
  idPrefix: string
  searchParams: Promise<Record<string, string | string[] | undefined>>
  /** A heading for screen readers, which the page doesn't show. */
  heading?: string
}

/** Sort, then Top's time range when it applies, then View, with no gap between the buttons. */
function Toolbar({
  base,
  feedView,
  idPrefix,
  query,
}: {
  base: string
  feedView: FeedView
  idPrefix: string
  query: FeedQuery
}) {
  const sorts: SortOption<(typeof HOME_SORTS)[number]>[] = HOME_SORTS.map((sort) => ({
    value: sort,
    label: SORT_LABELS[sort],
    href: sortHref(base, sort, query.t, DEFAULT_SORT),
  }))
  const ranges: SortOption<(typeof TIME_RANGES)[number]>[] = TIME_RANGES.map((range) => ({
    value: range,
    label: TIME_RANGE_LABELS[range],
    href: sortHref(base, query.sort, range, DEFAULT_SORT),
  }))
  return (
    <div className={styles.toolbar}>
      <SortMenu current={query.sort} id={`${idPrefix}-sort`} options={sorts} variant="feed" />
      {usesTimeRange(query.sort) ? (
        <SortMenu current={query.t} id={`${idPrefix}-range`} options={ranges} variant="feed" />
      ) : null}
      <DesignViewMenu current={feedView} />
    </div>
  )
}

/**
 * The Home feed: the sort and View menus, one page of cards, and the island that appends the
 * rest as the reader scrolls. A failing read is held by the boundary, so the page around it stays.
 */
export function HomeFeed({ base, heading, idPrefix, searchParams }: HomeFeedProps) {
  return (
    <div className={styles.page}>
      {heading ? <h1 className="visually-hidden">{heading}</h1> : null}
      <FeedError title="Couldn't load your home feed">
        <Suspense fallback={<FeedSkeleton />}>
          <HomeFeedBody base={base} idPrefix={idPrefix} searchParams={searchParams} />
        </Suspense>
      </FeedError>
    </div>
  )
}

async function HomeFeedBody({ base, idPrefix, searchParams }: HomeFeedProps) {
  const query = parseFeedQuery(await searchParams, HOME_SORTS)
  const { blurNsfw, feedView } = await getSettings()

  return (
    <>
      <Toolbar base={base} feedView={feedView} idPrefix={idPrefix} query={query} />
      <Suspense fallback={<FeedSkeleton view={feedView} />}>
        <HomeFeedPosts base={base} blurNsfw={blurNsfw} feedView={feedView} query={query} />
      </Suspense>
    </>
  )
}

async function HomeFeedPosts({
  base,
  blurNsfw,
  feedView,
  query,
}: {
  base: string
  blurNsfw: boolean
  feedView: FeedView
  query: FeedQuery
}) {
  let page: Page<PostView>
  try {
    page = await getFeed({ type: 'home' }, query, { communityDetail: true })
  } catch (error) {
    return <ForbiddenPanel reason={handleReadError(error)} />
  }
  const now = await requestTime()

  const first = page.items[0]?.fullname
  const empty = first === undefined

  if (empty && !page.after) {
    // Nothing on this page to anchor a cursor to, so Previous goes back to the first page.
    const start = { ...query, after: null, before: null, count: 0 }
    return (
      <>
        {/* A reload restoring to a cursor that left the listing falls back on this marker. */}
        <div data-feed-empty>
          <EmptyState title="Nothing here yet">
            There are no posts to show for this sort.
          </EmptyState>
        </div>
        {pageOffset(query) > 0 ? (
          <nav aria-label="Pages" className={styles.pages}>
            <a
              className={styles.pageLink}
              href={prevHref(base, start, '', DEFAULT_SORT)}
              rel="prev"
            >
              ← Previous
            </a>
          </nav>
        ) : null}
      </>
    )
  }

  const hasPrevious = pageOffset(query) > 0 && !empty
  // An empty page with a cursor has no post to anchor Previous to, so it goes back to the start.
  const previous = hasPrevious
    ? prevHref(base, query, first, DEFAULT_SORT)
    : pageOffset(query) > 0
      ? prevHref(base, { ...query, after: null, before: null, count: 0 }, '', DEFAULT_SORT)
      : null
  const showPrevious = previous !== null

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
            href={nextHref(base, query, page.after, DEFAULT_SORT)}
            rel="next"
          >
            Next →
          </a>
        </noscript>
      ) : null}
    </nav>
  )

  return (
    <>
      <section aria-label="Posts" className={styles.feed}>
        {empty ? null : (
          <ol className={posts.list} role="list">
            <HomePosts
              blurNsfw={blurNsfw}
              eagerFirst
              now={now}
              posts={page.items}
              view={feedView}
            />
          </ol>
        )}
        {page.after ? (
          <InfiniteFeed
            // Appended pages are rendered once and held in client state, so a changed blur or
            // view setting has to restart them.
            base={base}
            defaultSort={DEFAULT_SORT}
            key={`${feedKey(query)}:${blurNsfw}:${feedView}`}
            request={{
              source: { type: 'home' },
              sort: query.sort,
              t: query.t,
              after: page.after,
              count: pageOffset(query) + PAGE_SIZE,
              showSubreddit: true,
            }}
          />
        ) : (
          <FeedMore state="end" />
        )}
      </section>
      {showPrevious ? nav : page.after ? <noscript>{nav}</noscript> : null}
    </>
  )
}
