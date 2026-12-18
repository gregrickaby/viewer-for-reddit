import { Suspense } from 'react'

import { CompactPostCard } from '@/components/design/compact-post-card'
import { Notice } from '@/components/design/notice'
import { PostCard } from '@/components/design/post-card'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { mapCompactCard, mapPostCard, type PostCardSlots } from '@/components/feed/map-post-card'
import { DesignSave } from '@/components/islands/design-save'
import { DesignSearch } from '@/components/islands/design-search'
import { DesignViewMenu } from '@/components/islands/design-view-menu'
import { DesignVote } from '@/components/islands/design-vote'
import { SectionError } from '@/components/islands/section-error'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getFeed } from '@/lib/reddit/reads'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import { HOME_SORTS, nextHref, pageOffset, parseFeedQuery, prevHref } from '@/lib/url-state'
import type { Page, PostView } from '@/lib/view-models'

import styles from './design.module.css'
import { requireDevelopment } from './dev-only'

const BASE = '/design'

/**
 * Today's Home feed in the redesign's components, for trying them outside Storybook. Voting and
 * saving work; sharing and the post menu aren't wired yet: `slotsOf` is where they go.
 */
export default function DesignPage({ searchParams }: PageProps<'/design'>) {
  requireDevelopment()
  return (
    <div className={styles.page}>
      <div className={styles.search}>
        <DesignSearch />
      </div>
      <SectionError title="Couldn't load your home feed">
        <Suspense fallback={<DesignFeedSkeleton />}>
          <DesignFeed searchParams={searchParams} />
        </Suspense>
      </SectionError>
    </div>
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

async function DesignFeed({ searchParams }: Pick<PageProps<'/design'>, 'searchParams'>) {
  const query = parseFeedQuery(await searchParams, HOME_SORTS)

  let page: Page<PostView>
  try {
    page = await getFeed({ type: 'home' }, query, { communityDetail: true })
  } catch (error) {
    return <ForbiddenPanel reason={handleReadError(error)} />
  }
  const [{ blurNsfw, feedView }, now] = await Promise.all([getSettings(), requestTime()])

  const first = page.items[0]?.fullname
  const hasPrevious = pageOffset(query) > 0 && first !== undefined
  const defaultSort = HOME_SORTS[0]

  if (page.items.length === 0) {
    // Nothing on this page to anchor a cursor to, so Previous goes back to the first page.
    const start = { ...query, after: null, before: null, count: 0 }
    return (
      <>
        <div className={styles.notice}>
          <Notice>There are no posts to show for this sort.</Notice>
        </div>
        {pageOffset(query) > 0 ? (
          <nav aria-label="Pages" className={styles.pages}>
            <a className={styles.pageLink} href={prevHref(BASE, start, '', defaultSort)} rel="prev">
              ← Previous
            </a>
          </nav>
        ) : null}
      </>
    )
  }

  return (
    <>
      <div className={styles.toolbar}>
        <DesignViewMenu current={feedView} />
      </div>
      <section aria-label="Posts" className={styles.feed}>
        {page.items.map((post) => {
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
              href={prevHref(BASE, query, first, defaultSort)}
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
              href={nextHref(BASE, query, page.after, defaultSort)}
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
