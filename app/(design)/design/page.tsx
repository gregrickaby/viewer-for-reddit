import type { Viewport } from 'next'
import { Suspense } from 'react'

import { CompactPostCard } from '@/components/design/compact-post-card'
import { SortMenu, type SortOption } from '@/components/design/dropdown-menu'
import { Notice } from '@/components/design/notice'
import { PostCard } from '@/components/design/post-card'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { mapCompactCard, mapPostCard, type PostCardSlots } from '@/components/feed/map-post-card'
import { DesignSave } from '@/components/islands/design-save'
import { DesignViewMenu } from '@/components/islands/design-view-menu'
import { DesignVote } from '@/components/islands/design-vote'
import { SectionError } from '@/components/islands/section-error'
import { SORT_LABELS, TIME_RANGE_LABELS } from '@/lib/design-sorts'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getFeed } from '@/lib/reddit/reads'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import {
  HOME_SORTS,
  nextHref,
  pageOffset,
  parseFeedQuery,
  prevHref,
  sortHref,
  TIME_RANGES,
  usesTimeRange,
  type FeedQuery,
} from '@/lib/url-state'
import type { Page, PostView } from '@/lib/view-models'

import { DesignBottomBar } from './design-bottom-bar'
import { DesignHeader } from './design-header'
import { DesignSidebar } from './design-sidebar'
import styles from './design.module.css'
import { requireDevelopment } from './dev-only'

/** Lets the page draw under an iPhone's notch in landscape. The root's theme color stays. */
export const viewport: Viewport = { viewportFit: 'cover' }

const BASE = '/design'
const DEFAULT_SORT = HOME_SORTS[0]

/**
 * Today's Home feed in the redesign's components, for trying them outside Storybook. Voting and
 * saving work; sharing and the post menu aren't wired yet: `slotsOf` is where they go.
 */
export default function DesignPage({ searchParams }: PageProps<'/design'>) {
  requireDevelopment()
  return (
    <>
      <DesignHeader />
      <div className={styles.layout}>
        <DesignSidebar />
        <div className={styles.page}>
          <SectionError title="Couldn't load your home feed">
            <Suspense fallback={<DesignFeedSkeleton />}>
              <DesignFeed searchParams={searchParams} />
            </Suspense>
          </SectionError>
        </div>
      </div>
      <DesignBottomBar />
    </>
  )
}

/**
 * The islands are keyed on what the server sent, so a post whose vote or save changed elsewhere
 * (Reddit's truth after a reload, Next or Previous) starts from it instead of an old optimistic state.
 */
function slotsOf(post: PostView): PostCardSlots {
  return {
    save: <DesignSave fullname={post.fullname} key={String(post.saved)} saved={post.saved} />,
    vote: (
      <DesignVote
        disabled={post.flags.archived}
        fullname={post.fullname}
        hideScore={post.hideScore}
        key={`${post.likes}:${post.score}`}
        likes={post.likes}
        score={post.score}
      />
    ),
  }
}

/** Sort, then Top's time range when it applies, then View, with no gap between the buttons. */
function Toolbar({ feedView, query }: { feedView: 'card' | 'compact'; query: FeedQuery }) {
  const sorts: SortOption<(typeof HOME_SORTS)[number]>[] = HOME_SORTS.map((sort) => ({
    value: sort,
    label: SORT_LABELS[sort],
    href: sortHref(BASE, sort, query.t, DEFAULT_SORT),
  }))
  const ranges: SortOption<(typeof TIME_RANGES)[number]>[] = TIME_RANGES.map((range) => ({
    value: range,
    label: TIME_RANGE_LABELS[range],
    href: sortHref(BASE, query.sort, range, DEFAULT_SORT),
  }))
  return (
    <div className={styles.toolbar}>
      <SortMenu current={query.sort} id="design-sort" options={sorts} variant="feed" />
      {usesTimeRange(query.sort) ? (
        <SortMenu current={query.t} id="design-range" options={ranges} variant="feed" />
      ) : null}
      <DesignViewMenu current={feedView} />
    </div>
  )
}

/** Each post once, the first time it appears: Reddit's listings can repeat one. */
function unique(posts: PostView[]): PostView[] {
  const seen = new Set<string>()
  return posts.filter((post) => !seen.has(post.id) && seen.add(post.id))
}

async function DesignFeed({ searchParams }: Pick<PageProps<'/design'>, 'searchParams'>) {
  const query = parseFeedQuery(await searchParams, HOME_SORTS)

  let page: Page<PostView>
  try {
    page = await getFeed({ type: 'home' }, query, { communityDetail: true })
  } catch (error) {
    const reason = handleReadError(error)
    const { feedView } = await getSettings()
    return (
      <>
        <Toolbar feedView={feedView} query={query} />
        <ForbiddenPanel reason={reason} />
      </>
    )
  }
  const [{ blurNsfw, feedView }, now] = await Promise.all([getSettings(), requestTime()])

  const first = page.items[0]?.fullname
  const hasPrevious = pageOffset(query) > 0 && first !== undefined

  if (page.items.length === 0) {
    // Nothing on this page to anchor a cursor to, so Previous goes back to the first page.
    const start = { ...query, after: null, before: null, count: 0 }
    return (
      <>
        <Toolbar feedView={feedView} query={query} />
        <div className={styles.notice}>
          <Notice>There are no posts to show for this sort.</Notice>
        </div>
        {pageOffset(query) > 0 ? (
          <nav aria-label="Pages" className={styles.pages}>
            <a
              className={styles.pageLink}
              href={prevHref(BASE, start, '', DEFAULT_SORT)}
              rel="prev"
            >
              ← Previous
            </a>
          </nav>
        ) : null}
      </>
    )
  }

  return (
    <>
      <Toolbar feedView={feedView} query={query} />
      <section aria-label="Posts" className={styles.feed}>
        {unique(page.items).map((post) => {
          const options = { blurNsfw, now, slots: slotsOf(post) }
          return feedView === 'compact' ? (
            <CompactPostCard key={post.id} {...mapCompactCard(post, options)} />
          ) : (
            <PostCard key={post.id} {...mapPostCard(post, options)} />
          )
        })}
      </section>
      {hasPrevious || page.after ? (
        <nav aria-label="Pages" className={styles.pages}>
          {hasPrevious ? (
            <a
              className={styles.pageLink}
              href={prevHref(BASE, query, first, DEFAULT_SORT)}
              rel="prev"
            >
              ← Previous
            </a>
          ) : (
            <span />
          )}
          {page.after ? (
            <a
              className={styles.pageLink}
              href={nextHref(BASE, query, page.after, DEFAULT_SORT)}
              rel="next"
            >
              Next →
            </a>
          ) : null}
        </nav>
      ) : (
        <p className={styles.end}>You&apos;ve reached the end.</p>
      )}
    </>
  )
}

function DesignFeedSkeleton() {
  return (
    <div aria-busy="true" className={styles.loading}>
      <span className="visually-hidden">Loading posts…</span>
      {[0, 1, 2].map((index) => (
        <span aria-hidden="true" className={`skeleton ${styles.loadingCard}`} key={index} />
      ))}
    </div>
  )
}
