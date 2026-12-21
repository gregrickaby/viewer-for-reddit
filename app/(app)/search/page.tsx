import type { Metadata } from 'next'
import { Suspense } from 'react'

import styles from '@/app/(app)/search/search-page.module.css'
import { Breadcrumb } from '@/components/design/breadcrumb'
import { EmptyState } from '@/components/design/empty-state'
import { FeedMore } from '@/components/design/feed-more'
import { FeedSkeleton } from '@/components/design/feed-skeleton'
import { SearchPanel, SearchPanelGroup } from '@/components/design/search-panel'
import { SearchSection } from '@/components/design/search-section'
import { Tabs } from '@/components/design/tabs'
import { readFailure } from '@/components/feed/read-failure'
import { FeedError } from '@/components/islands/feed-error'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { ContentReveal, PageTransition } from '@/components/motion/transitions'
import {
  SearchCommunityRows,
  SearchList,
  SearchPersonRows,
  SearchPostRows,
} from '@/components/search/search-rows'
import { optionalRead } from '@/lib/reddit/optional-read'
import {
  searchAll,
  searchPeople,
  searchPeoplePreview,
  searchPosts,
  searchSubreddits,
} from '@/lib/reddit/people'
import { getMyMultis } from '@/lib/reddit/reads'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import {
  href,
  nextHref,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  parseText,
  pick,
  prevHref,
  SEARCH_TABS,
  type FeedQuery,
  type HrefQuery,
  type SearchTab,
} from '@/lib/url-state'
import type { ListItem, MultiView, SubredditView } from '@/lib/view-models'

export const metadata: Metadata = { title: 'Search' }

const SORTS = ['new'] as const

const LABELS: Record<SearchTab, string> = {
  all: 'All',
  posts: 'Posts',
  communities: 'Communities',
  people: 'Profiles',
}

/** What an empty tab says it found nothing of. */
const NOUNS: Record<SearchTab, string> = {
  all: 'results',
  posts: 'posts',
  communities: 'communities',
  people: 'people',
}

/** The address of a search tab; All has no `tab`. */
function tabHref(q: string, tab: SearchTab) {
  return href('/search', { q, tab: tab === 'all' ? null : tab })
}

type Found =
  | { tab: 'all'; communities: SubredditView[]; posts: ListItem[]; after: string | null }
  | { tab: 'posts'; posts: ListItem[]; after: string | null }
  | { tab: 'communities'; rows: SubredditView[]; multis?: MultiView[]; after: string | null }
  | { tab: 'people'; rows: SubredditView[]; after: string | null }

async function search(q: string, tab: SearchTab, query: FeedQuery): Promise<Found> {
  if (tab === 'all') {
    const { communities, posts } = await searchAll(q, query)
    return { tab, communities, posts: posts.items, after: posts.after }
  }
  if (tab === 'posts') {
    const page = await searchPosts(q, query)
    return { tab, posts: page.items, after: page.after }
  }
  if (tab === 'people') {
    const page = await searchPeople(q, query)
    return { tab, rows: page.items, after: page.after }
  }
  const [page, multis] = await Promise.all([
    searchSubreddits(q, query),
    optionalRead('search-multis', getMyMultis, undefined),
  ])
  return { tab, rows: page.items, multis, after: page.after }
}

/** The fullname the Previous link anchors to: the first row on the page. */
function firstOf(found: Found): string | undefined {
  if (found.tab === 'all' || found.tab === 'posts') {
    const first = found.posts.find((item) => item.kind === 'post')
    return first?.kind === 'post' ? first.post.fullname : undefined
  }
  return found.rows[0]?.fullname
}

function isEmpty(found: Found): boolean {
  if (found.tab === 'all') return found.posts.length === 0 && found.communities.length === 0
  if (found.tab === 'posts') return found.posts.length === 0
  return found.rows.length === 0
}

function PanelContents({
  communities,
  people,
  q,
}: {
  communities: SubredditView[]
  people: SubredditView[]
  q: string
}) {
  if (communities.length === 0 && people.length === 0) return null
  return (
    <SearchPanel>
      {communities.length > 0 ? (
        <SearchPanelGroup
          moreHref={tabHref(q, 'communities')}
          moreLabel="See more communities"
          title="Communities"
        >
          <SearchCommunityRows items={communities} panel />
        </SearchPanelGroup>
      ) : null}
      {people.length > 0 ? (
        <SearchPanelGroup
          moreHref={tabHref(q, 'people')}
          moreLabel="See more profiles"
          title="People"
        >
          <SearchPersonRows items={people} panel />
        </SearchPanelGroup>
      ) : null}
    </SearchPanel>
  )
}

/** The panel's people come from their own request, so the results never wait for them; if it fails they are left out. */
async function PanelWithPeople({ communities, q }: { communities: SubredditView[]; q: string }) {
  const people = await optionalRead('search-people-preview', () => searchPeoplePreview(q), [])
  return <PanelContents communities={communities} people={people} q={q} />
}

async function Results({ searchParams }: Pick<PageProps<'/search'>, 'searchParams'>) {
  const params = await searchParams
  const q = parseText(params.q)
  if (!q) {
    return (
      <EmptyState title="Find communities, people, and posts">
        Search by name or topic, like &quot;typescript&quot; or &quot;houseplants&quot;.
      </EmptyState>
    )
  }

  const tab = pick(SEARCH_TABS, params.tab)
  const query = parseFeedQuery(params, SORTS)
  let found: Found
  try {
    found = await search(q, tab, query)
  } catch (error) {
    return readFailure(error)
  }
  const shownPosts = found.tab === 'all' || found.tab === 'posts'
  const [{ blurNsfw }, now] = shownPosts
    ? await Promise.all([getSettings(), requestTime()])
    : [{ blurNsfw: false }, 0]

  const extra: HrefQuery = { q, tab: tab === 'all' ? null : tab }
  const { after } = found
  const first = firstOf(found)
  const empty = isEmpty(found) && !after
  const cursor = query.after ?? query.before ?? 'first'
  const hasPrevious = pageOffset(query) > 0
  // An empty page with a cursor has no row to anchor Previous to, so it goes back to the start.
  const previous = !hasPrevious
    ? null
    : first
      ? prevHref('/search', query, first, 'new', extra)
      : prevHref('/search', { ...query, after: null, before: null, count: 0 }, '', 'new', extra)
  const firstPage = !query.after && !query.before
  const nav = (
    <nav aria-label="Pages" className={styles.pages}>
      {previous ? (
        <a className={styles.pageLink} href={previous} rel="prev">
          ← Previous
        </a>
      ) : (
        <span />
      )}
      {after ? (
        // The island loads the next page; this link is for readers without JavaScript.
        <noscript>
          <a
            className={styles.pageLink}
            href={nextHref('/search', query, after, 'new', extra)}
            rel="next"
          >
            Next →
          </a>
        </noscript>
      ) : null}
    </nav>
  )

  const communities = found.tab === 'all' ? found.communities : []
  const posts =
    found.tab === 'all' || found.tab === 'posts' ? (
      <SearchPostRows blurNsfw={blurNsfw} items={found.posts} now={now} />
    ) : null

  return (
    <div className={styles.layout}>
      <div className={styles.results}>
        <div className={styles.tabs}>
          <Tabs
            label="Search types"
            look="pill"
            tabs={SEARCH_TABS.map((value) => ({
              href: tabHref(q, value),
              label: LABELS[value],
              current: value === tab,
            }))}
          />
        </div>
        <div className={styles.found}>
          <ContentReveal contentKey={`${q}:${tab}:${cursor}`}>
            {empty ? (
              <div data-feed-empty>
                <EmptyState title={`No ${NOUNS[tab]} match "${q}"`}>
                  Try a shorter or different word.
                </EmptyState>
              </div>
            ) : found.tab === 'all' ? (
              <div>
                {communities.length > 0 ? (
                  <SearchSection moreHref={tabHref(q, 'communities')} title="Communities">
                    <SearchCommunityRows items={communities} />
                  </SearchSection>
                ) : null}
                {found.posts.length > 0 ? (
                  <SearchSection
                    moreHref={cursor === 'first' ? tabHref(q, 'posts') : undefined}
                    title="Posts"
                  >
                    {posts}
                  </SearchSection>
                ) : null}
              </div>
            ) : (
              <SearchList>
                {found.tab === 'posts' ? (
                  posts
                ) : found.tab === 'communities' ? (
                  <SearchCommunityRows items={found.rows} multis={found.multis} />
                ) : (
                  <SearchPersonRows items={found.rows} />
                )}
              </SearchList>
            )}
          </ContentReveal>
          {empty ? null : after ? (
            <InfiniteFeed
              base="/search"
              defaultSort="new"
              extra={extra}
              key={`${q}:${tab}:${cursor}:${blurNsfw}`}
              request={{
                source: { type: 'search', q, tab },
                sort: query.sort,
                t: query.t,
                after,
                count: pageOffset(query) + PAGE_SIZE,
                showSubreddit: true,
              }}
            />
          ) : (
            <FeedMore state="end" />
          )}
        </div>
        {previous ? nav : after ? <noscript>{nav}</noscript> : null}
      </div>
      {found.tab === 'all' && firstPage ? (
        <div className={styles.side}>
          <Suspense fallback={<PanelContents communities={communities} people={[]} q={q} />}>
            <PanelWithPeople communities={communities} q={q} />
          </Suspense>
        </div>
      ) : null}
    </div>
  )
}

export default function SearchPage({ searchParams }: PageProps<'/search'>) {
  return (
    <PageTransition>
      <div className={styles.page}>
        <div className={styles.back}>
          <Breadcrumb href="/home">Home</Breadcrumb>
        </div>
        <h1 className="visually-hidden">Search</h1>
        <FeedError title="Couldn't search Reddit">
          <Suspense fallback={<FeedSkeleton />}>
            <Results searchParams={searchParams} />
          </Suspense>
        </FeedError>
      </div>
    </PageTransition>
  )
}
