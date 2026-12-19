import { Suspense, type ReactNode } from 'react'

import { SortMenu, type SortOption } from '@/components/design/dropdown-menu'
import { EmptyState } from '@/components/design/empty-state'
import { FeedMore } from '@/components/design/feed-more'
import { FeedSkeleton } from '@/components/design/feed-skeleton'
import { DesignViewMenu } from '@/components/islands/design-view-menu'
import { FeedError } from '@/components/islands/feed-error'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { ContentReveal } from '@/components/motion/transitions'
import { SORT_LABELS, TIME_RANGE_LABELS } from '@/lib/design-sorts'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getFeed, type FeedSource } from '@/lib/reddit/reads'
import { requestTime } from '@/lib/request-time'
import { getSettings, type FeedView } from '@/lib/settings'
import {
  feedKey,
  nextHref,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  prevHref,
  sortHref,
  TIME_RANGES,
  usesTimeRange,
  type FeedQuery,
  type FeedSort,
} from '@/lib/url-state'
import type { Page, PostView } from '@/lib/view-models'

import { ForbiddenPanel } from './forbidden-panel'
import { HomePosts } from './home-posts'
import posts from './home-posts.module.css'
import styles from './listing-feed.module.css'

export interface ListingFeedProps {
  /** Which feed to read, and the one `loadMoreFeed` reads the later pages of. */
  source: FeedSource
  /** The route the sorts and cursors link to, such as `/r/popular`. */
  base: string
  /** Allowed sorts; the first is the default and is left out of URLs. */
  sorts: readonly FeedSort[]
  searchParams: Promise<Record<string, string | string[] | undefined>>
  /** What the error panel says when the page can't draw. */
  errorTitle: string
  /** Starts the ids of the two menus, which must be unique on the page. */
  idPrefix: string
  /** The page's heading, drawn above the feed. */
  header?: ReactNode
}

/** A visible page heading, with who the page belongs to under it when someone else's. */
export function ListingTitle({ title, owner }: { title: string; owner?: string }) {
  return (
    <div className={styles.heading}>
      <h1 className={styles.title}>{title}</h1>
      {owner ? <p className={styles.owner}>by u/{owner}</p> : null}
    </div>
  )
}

/** What a page of this feed waits behind: the same column, a heading and toolbar of the same height, and the posts' placeholders. */
export function ListingFeedSkeleton({
  titled = false,
  owned = false,
}: {
  /** Reserves the visible heading of a page that has one. */
  titled?: boolean
  /** Reserves the line naming the owner under that heading. */
  owned?: boolean
}) {
  return (
    <div className={styles.page}>
      {titled ? (
        <div aria-hidden="true" className={styles.heading}>
          <span className={`skeleton ${styles.titleSkeleton}`} />
          {owned ? <span className={`skeleton ${styles.ownerSkeleton}`} /> : null}
        </div>
      ) : null}
      <div aria-hidden="true" className={styles.toolbar}>
        <span className={`skeleton ${styles.toolbarSkeleton}`} />
      </div>
      <FeedSkeleton />
    </div>
  )
}

/** Sort, then Top's time range when it applies, then View, with no gap between the buttons. */
function Toolbar({
  base,
  feedView,
  idPrefix,
  query,
  sorts: allowed,
}: Pick<ListingFeedProps, 'base' | 'idPrefix'> & {
  feedView: FeedView
  query: FeedQuery
  sorts: readonly FeedSort[]
}) {
  const defaultSort = allowed[0]!
  const sorts: SortOption<FeedSort>[] = allowed.map((sort) => ({
    value: sort,
    label: SORT_LABELS[sort],
    href: sortHref(base, sort, query.t, defaultSort),
  }))
  const ranges: SortOption<(typeof TIME_RANGES)[number]>[] = TIME_RANGES.map((range) => ({
    value: range,
    label: TIME_RANGE_LABELS[range],
    href: sortHref(base, query.sort, range, defaultSort),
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
 * A feed drawn the Home way: the sort and View menus, one page of cards, and the island that
 * appends the rest as the reader scrolls. A failing read is held by the boundary, so the page
 * around it stays. A plain function, so a page's own components can call it.
 */
export function ListingFeed({ header, errorTitle, ...feed }: ListingFeedProps) {
  return (
    <div className={styles.page}>
      {header}
      <FeedError title={errorTitle}>
        <Suspense fallback={<FeedSkeleton />}>
          <ListingFeedBody {...feed} />
        </Suspense>
      </FeedError>
    </div>
  )
}

async function ListingFeedBody({
  base,
  idPrefix,
  searchParams,
  sorts,
  source,
}: Omit<ListingFeedProps, 'errorTitle' | 'header'>) {
  const query = parseFeedQuery(await searchParams, sorts)
  const { blurNsfw, feedView } = await getSettings()

  return (
    <>
      <Toolbar base={base} feedView={feedView} idPrefix={idPrefix} query={query} sorts={sorts} />
      <Suspense fallback={<FeedSkeleton view={feedView} />}>
        <ListingFeedPosts
          base={base}
          blurNsfw={blurNsfw}
          feedView={feedView}
          query={query}
          sorts={sorts}
          source={source}
        />
      </Suspense>
    </>
  )
}

async function ListingFeedPosts({
  base,
  blurNsfw,
  feedView,
  query,
  sorts,
  source,
}: Pick<ListingFeedProps, 'base' | 'sorts' | 'source'> & {
  blurNsfw: boolean
  feedView: FeedView
  query: FeedQuery
}) {
  const defaultSort = sorts[0]!
  let page: Page<PostView>
  try {
    page = await getFeed(source, query, { communityDetail: true })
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
            <a className={styles.pageLink} href={prevHref(base, start, '', defaultSort)} rel="prev">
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
    ? prevHref(base, query, first, defaultSort)
    : pageOffset(query) > 0
      ? prevHref(base, { ...query, after: null, before: null, count: 0 }, '', defaultSort)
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
            href={nextHref(base, query, page.after, defaultSort)}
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
          <ContentReveal contentKey={feedKey(query)}>
            <ol className={posts.list} role="list">
              <HomePosts
                blurNsfw={blurNsfw}
                eagerFirst
                now={now}
                posts={page.items}
                view={feedView}
              />
            </ol>
          </ContentReveal>
        )}
        {page.after ? (
          <InfiniteFeed
            // Appended pages are rendered once and held in client state, so a changed blur or
            // view setting has to restart them.
            base={base}
            defaultSort={defaultSort}
            key={`${feedKey(query)}:${blurNsfw}:${feedView}`}
            request={{
              source,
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
