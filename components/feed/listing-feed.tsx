import { unstable_rethrow } from 'next/navigation'
import { Suspense, type ReactNode } from 'react'

import type { PullRequest } from '@/app/actions/pull'
import { CommunityHighlights } from '@/components/design/community/community-highlights'
import { FeedMore } from '@/components/design/feed/feed-more'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { FlairFilter } from '@/components/design/feed/flair-filter'
import { ButtonLink } from '@/components/design/ui/button'
import { SortMenu, type SortOption } from '@/components/design/ui/dropdown-menu'
import { EmptyState } from '@/components/design/ui/empty-state'
import { FeedError } from '@/components/islands/feed-error'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { Pulled } from '@/components/islands/pulled'
import { ViewMenu } from '@/components/islands/view-menu'
import { ContentReveal } from '@/components/motion/transitions'
import { feedRoute } from '@/lib/feed/feed-route'
import { isCommunityFeed } from '@/lib/feed/feed-source'
import { SORT_LABELS, TIME_RANGE_LABELS } from '@/lib/feed/sorts'
import { withoutEmojiCodes } from '@/lib/format'
import { getWidgetFlairs } from '@/lib/reddit/community-panel'
import { RedditForbiddenError } from '@/lib/reddit/errors'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getFeed, getSubreddit, type FeedSource } from '@/lib/reddit/reads'
import { requestTime } from '@/lib/request-time'
import { getSettings, type FeedView } from '@/lib/settings'
import {
  feedKey,
  FLAIR_SORTS,
  flairFilter,
  nextHref,
  parseFlair,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  prevHref,
  sortHref,
  TIME_RANGES,
  usesTimeRange,
  type FeedQuery,
  type FeedSort,
  type HrefQuery,
} from '@/lib/url-state'
import type { Page, PostView } from '@/lib/view-models'

import { colorPostFlairs } from './color-flairs'
import { HomePosts } from './home-posts'
import posts from './home-posts.module.css'
import styles from './listing-feed.module.css'
import { mapHighlight } from './map-post-card'
import { readFailure } from './read-failure'

export { ListingBackLink, ListingTitle } from './listing-heading'

interface ListingFeedProps {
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
  /** A community page's read of its details, shared with its header. */
  details?: Promise<unknown>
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

/** The flair a feed is filtered by, as its links carry it. */
function flairExtra(source: FeedSource): HrefQuery {
  const flair = source.type === 'subreddit' ? source.flair : undefined
  return flair === undefined ? {} : { f: flairFilter(flair) }
}

/** Sort, then Top's time range when it applies, then View, with no gap between the buttons. */
function Toolbar({
  base,
  extra,
  feedView,
  idPrefix,
  query,
  sorts: allowed,
}: Pick<ListingFeedProps, 'base' | 'idPrefix'> & {
  extra: HrefQuery
  feedView: FeedView
  query: FeedQuery
  sorts: readonly FeedSort[]
}) {
  const defaultSort = allowed[0]!
  const sorts: SortOption<FeedSort>[] = allowed.map((sort) => ({
    value: sort,
    label: SORT_LABELS[sort],
    href: sortHref(base, sort, query.t, defaultSort, extra),
  }))
  const ranges: SortOption<(typeof TIME_RANGES)[number]>[] = TIME_RANGES.map((range) => ({
    value: range,
    label: TIME_RANGE_LABELS[range],
    href: sortHref(base, query.sort, range, defaultSort, extra),
  }))
  return (
    <div className={styles.toolbar}>
      <SortMenu current={query.sort} id={`${idPrefix}-sort`} options={sorts} variant="feed" />
      {usesTimeRange(query.sort) ? (
        <SortMenu current={query.t} id={`${idPrefix}-range`} options={ranges} variant="feed" />
      ) : null}
      <ViewMenu current={feedView} />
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
  details,
  idPrefix,
  searchParams,
  sorts,
  source,
}: Omit<ListingFeedProps, 'errorTitle' | 'header'>) {
  const params = await searchParams
  // Only a community's own page filters by flair; anywhere else `f` is ignored.
  const flair = source.type === 'subreddit' && isCommunityFeed(source) ? parseFlair(params.f) : null
  const feed = flair !== null && source.type === 'subreddit' ? { ...source, flair } : source
  const allowed = flair === null ? sorts : FLAIR_SORTS
  const query = parseFeedQuery(params, allowed)
  const { blurNsfw, feedView } = await getSettings()

  // A name that isn't one has nothing to sort.
  const toolbar = feedRoute(feed) ? (
    <Toolbar
      base={base}
      extra={flairExtra(feed)}
      feedView={feedView}
      idPrefix={idPrefix}
      query={query}
      sorts={allowed}
    />
  ) : null

  return (
    <>
      {flair === null || source.type !== 'subreddit' ? null : (
        // The chip is gray until the community's flairs are read, and stays so without them.
        <Suspense
          fallback={<FlairFilter clearHref={base} label={withoutEmojiCodes(flair) || flair} />}
        >
          <ColoredFlairFilter clearHref={base} community={source.name} flair={flair} />
        </Suspense>
      )}
      {source.type === 'subreddit' && isCommunityFeed(source) ? (
        // A sibling of the posts, so neither waits for the other. The empty box holds its place.
        <Suspense
          fallback={
            <div aria-hidden="true" className={styles.toolbar}>
              <span className={styles.toolbarSkeleton} />
            </div>
          }
        >
          <UnlessClosed details={details} name={source.name}>
            {toolbar}
          </UnlessClosed>
        </Suspense>
      ) : (
        toolbar
      )}
      <Suspense fallback={<FeedSkeleton view={feedView} />}>
        <ListingFeedPosts
          base={base}
          blurNsfw={blurNsfw}
          feedView={feedView}
          query={query}
          sorts={allowed}
          source={feed}
        />
      </Suspense>
    </>
  )
}

async function ColoredFlairFilter({
  clearHref,
  community,
  flair,
}: {
  clearHref: string
  community: string
  flair: string
}) {
  const known = await optionalRead(
    'flair-colors',
    () => getWidgetFlairs(community, { read: true }),
    [],
  )
  return (
    <FlairFilter
      clearHref={clearHref}
      color={known.find((entry) => entry.filter === flair && entry.backgroundColor)}
      label={withoutEmojiCodes(flair) || flair}
    />
  )
}

/**
 * A community that refuses its details has nothing to sort, so its menus aren't drawn at all.
 * Any other failure keeps them: the header and the posts say what went wrong.
 */
async function UnlessClosed({
  children,
  details,
  name,
}: {
  children: ReactNode
  details: Promise<unknown> | undefined
  name: string
}) {
  try {
    await (details ?? getSubreddit(name))
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof RedditForbiddenError) return null
  }
  return children
}

/**
 * A community's highlights over its posts, with the rule between them, as one block of the page:
 * the rule's own 8px margins are the whole space around it, which the page's 16px row gap would
 * otherwise add to.
 */
function PinnedAbove({ children, row }: { children: ReactNode; row: ReactNode }) {
  if (!row) return children
  return (
    <div>
      {row}
      <hr className={styles.divider} />
      {children}
    </div>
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
  // A community's own page names each post's author, so it doesn't ask for the community's look.
  const own = isCommunityFeed(source)
  let page: Page<PostView>
  try {
    page = await getFeed(source, query, { communityDetail: !own })
  } catch (error) {
    const panel = readFailure(error, own && source.type === 'subreddit' ? source.name : undefined)
    // A community that refuses its posts has nothing to sort: the mark hides the menus.
    return own && error instanceof RedditForbiddenError ? (
      <div data-feed-refused>{panel}</div>
    ) : (
      panel
    )
  }
  if (own && source.type === 'subreddit') {
    page = { ...page, items: await colorPostFlairs(page.items, source.name, true) }
  }
  // The action builds the address itself; only which of a custom feed's two it is comes from here.
  const mine = base.startsWith('/m/')
  const request: PullRequest = { type: 'listing', source, mine, query }
  return (
    <Pulled request={request}>
      {await drawListing({ base, source, sorts, query }, page, { blurNsfw, feedView })}
    </Pulled>
  )
}

/** One page of a feed: the server renders draw it, and so does a pull to refresh. */
export async function drawListing(
  {
    base,
    source,
    sorts,
    query,
  }: Pick<ListingFeedProps, 'base' | 'sorts' | 'source'> & { query: FeedQuery },
  page: Page<PostView>,
  settings?: { blurNsfw: boolean; feedView: FeedView },
) {
  const { blurNsfw, feedView } = settings ?? (await getSettings())
  const defaultSort = sorts[0]!
  const own = isCommunityFeed(source)
  const flair = source.type === 'subreddit' ? source.flair : undefined
  const extra = flairExtra(source)
  // The same sort and page of another flair is another list.
  const key = `${flair ?? ''}:${feedKey(query)}`
  const now = await requestTime()

  // Pinned posts of a community's first page are shown as its highlights, not again in the feed.
  // Later pages keep theirs as cards, so no post is lost or shown twice.
  // A filtered feed has none: a pinned post that matches is one of its results.
  const pinned =
    own && flair === undefined && !query.after && !query.before
      ? page.items.filter((post) => post.flags.stickied)
      : []
  const unpinned =
    pinned.length > 0 ? page.items.filter((post) => !post.flags.stickied) : page.items
  // A pull to refresh reads the posts alone, so it colors them from the saved widgets.
  const items =
    own && source.type === 'subreddit' ? await colorPostFlairs(unpinned, source.name) : unpinned

  const row = pinned.length > 0 ? <CommunityHighlights items={pinned.map(mapHighlight)} /> : null
  const first = items[0]?.fullname
  const empty = first === undefined

  // Only pinned posts and no next page: the highlights are the whole feed.
  if (empty && !page.after && row) return row

  if (empty && !page.after) {
    // Nothing on this page to anchor a cursor to, so Previous goes back to the first page.
    const start = { ...query, after: null, before: null, count: 0 }
    return (
      <>
        {/* A reload restoring to a cursor that left the listing falls back on this marker. */}
        <div data-feed-empty>
          {flair === undefined ? (
            <EmptyState title="Nothing here yet">
              There are no posts to show for this sort.
            </EmptyState>
          ) : (
            <EmptyState
              action={
                <ButtonLink href={base} variant="secondary">
                  Show all posts
                </ButtonLink>
              }
              title="No posts with this flair"
            >
              There are no posts to show for this flair and sort.
            </EmptyState>
          )}
        </div>
        {pageOffset(query) > 0 ? (
          <nav aria-label="Pages" className={styles.pages}>
            <a
              className={styles.pageLink}
              href={prevHref(base, start, '', defaultSort, extra)}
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
    ? prevHref(base, query, first, defaultSort, extra)
    : pageOffset(query) > 0
      ? prevHref(base, { ...query, after: null, before: null, count: 0 }, '', defaultSort, extra)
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
            href={nextHref(base, query, page.after, defaultSort, extra)}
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
      <PinnedAbove row={row}>
        <section aria-label="Posts" className={styles.feed}>
          {empty ? null : (
            <ContentReveal contentKey={key}>
              <ol className={posts.list} role="list">
                <HomePosts
                  blurNsfw={blurNsfw}
                  byline={own ? 'author' : 'community'}
                  eagerFirst
                  now={now}
                  posts={items}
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
              extra={extra}
              key={`${key}:${blurNsfw}:${feedView}`}
              request={{
                source,
                sort: query.sort,
                t: query.t,
                after: page.after,
                count: pageOffset(query) + PAGE_SIZE,
                shown: page.items.map((post) => post.fullname),
              }}
            />
          ) : (
            <FeedMore state="end" />
          )}
        </section>
      </PinnedAbove>
      {showPrevious ? nav : page.after ? <noscript>{nav}</noscript> : null}
    </>
  )
}
