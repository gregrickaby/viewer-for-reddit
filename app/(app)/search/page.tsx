import type { Metadata } from 'next'
import { Suspense } from 'react'

import styles from '@/app/(app)/feed-page.module.css'
import feed from '@/components/feed/feed.module.css'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { firstFullname, ItemList } from '@/components/feed/item-list'
import { Pagination } from '@/components/feed/pagination'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { SectionError } from '@/components/islands/section-error'
import {
  ContentReveal,
  PageTransition,
  Reveal,
  SkeletonExit,
} from '@/components/motion/transitions'
import { SubredditRows, SubredditRowsSkeleton } from '@/components/subreddit/subreddit-row'
import { BackLink } from '@/components/ui/back-link'
import { Tabs } from '@/components/ui/tabs'
import { searchPeople, searchPosts, searchSubreddits } from '@/lib/reddit/people'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMyMultis } from '@/lib/reddit/reads'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import {
  href,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  parseText,
  pick,
  SEARCH_TABS,
  type FeedQuery,
  type SearchTab,
} from '@/lib/url-state'
import type { ListItem, MultiView, Page, SubredditView } from '@/lib/view-models'

export const metadata: Metadata = { title: 'Search' }

const SORTS = ['new'] as const

const LABELS: Record<SearchTab, string> = {
  communities: 'Communities',
  people: 'People',
  posts: 'Posts',
}

type Found =
  | { tab: 'communities' | 'people'; page: Page<SubredditView>; multis?: MultiView[] }
  | { tab: 'posts'; page: Page<ListItem> }

async function search(q: string, tab: SearchTab, query: FeedQuery): Promise<Found> {
  if (tab === 'people') return { tab, page: await searchPeople(q, query) }
  if (tab === 'posts') return { tab, page: await searchPosts(q, query) }
  const [results, multis] = await Promise.all([
    searchSubreddits(q, query),
    getMyMultis().catch(() => undefined),
  ])
  return { tab, page: results, multis }
}

async function Results({ searchParams }: Pick<PageProps<'/search'>, 'searchParams'>) {
  const params = await searchParams
  const q = parseText(params.q)
  if (!q) {
    return (
      <div className={feed.notice}>
        <p className={feed.noticeTitle}>Find communities, people, and posts</p>
        <p>Search by name or topic, like &quot;typescript&quot; or &quot;houseplants&quot;.</p>
      </div>
    )
  }

  const tab = pick(SEARCH_TABS, params.tab)
  const query = parseFeedQuery(params, SORTS)
  let found: Found
  try {
    found = await search(q, tab, query)
  } catch (error) {
    return <ForbiddenPanel reason={handleReadError(error)} />
  }
  const [{ blurNsfw, layout }, now] =
    found.tab === 'posts'
      ? await Promise.all([getSettings(), requestTime()])
      : [{ blurNsfw: false, layout: 'full-bleed' as const }, 0]
  const { items } = found.page
  const first =
    found.tab === 'posts' ? firstFullname(found.page.items) : found.page.items[0]?.fullname
  const extra = { q, tab: tab === 'communities' ? null : tab }
  const { after } = found.page

  return (
    <section aria-label={`${LABELS[tab]} matching ${q}`} className={feed.feed}>
      <Tabs
        label="Search types"
        tabs={SEARCH_TABS.map((value) => ({
          href: href('/search', { q, tab: value === 'communities' ? null : value }),
          label: LABELS[value],
          current: value === tab,
        }))}
      />
      <ContentReveal
        contentKey={`${q}:${tab}:${query.after ?? query.before ?? 'first'}`}
        name="search-results"
      >
        <div className={feed.list}>
          {found.tab === 'posts' ? (
            <ItemList
              blurNsfw={blurNsfw}
              empty={{
                title: `No posts match "${q}"`,
                detail: 'Try a shorter or different word.',
              }}
              items={found.page.items}
              layout={layout}
              now={now}
            />
          ) : items.length > 0 ? (
            <SubredditRows
              items={found.page.items}
              multis={found.tab === 'communities' ? found.multis : undefined}
              showDescription
            />
          ) : (
            <div className={feed.notice}>
              <p className={feed.noticeTitle}>{`No ${LABELS[tab].toLowerCase()} match "${q}"`}</p>
              <p>Try a shorter or different word.</p>
            </div>
          )}
        </div>
      </ContentReveal>
      {after ? (
        <InfiniteFeed
          base="/search"
          defaultSort="new"
          extra={extra}
          key={`${q}:${tab}:${query.after ?? query.before ?? 'first'}:${blurNsfw}:${layout}`}
          request={{
            source: { type: 'search', q, tab },
            sort: query.sort,
            t: query.t,
            after,
            count: pageOffset(query) + PAGE_SIZE,
            showSubreddit: true,
          }}
        />
      ) : null}
      <Pagination
        after={after}
        base="/search"
        defaultSort="new"
        extra={extra}
        firstFullname={first}
        infinite
        query={query}
      />
    </section>
  )
}

export default function SearchPage({ searchParams }: PageProps<'/search'>) {
  return (
    <PageTransition>
      <div className={styles.page}>
        <BackLink href="/home">Home</BackLink>
        <h1 className={styles.title}>Search</h1>
        <SectionError title="Couldn't search Reddit">
          <Suspense
            fallback={
              <SkeletonExit>
                <SubredditRowsSkeleton />
              </SkeletonExit>
            }
          >
            <Reveal>
              <Results searchParams={searchParams} />
            </Reveal>
          </Suspense>
        </SectionError>
      </div>
    </PageTransition>
  )
}
