import { Suspense } from 'react'

import styles from '@/app/(app)/search/search-page.module.css'
import { FeedMore } from '@/components/design/feed/feed-more'
import { SearchPanel, SearchPanelGroup } from '@/components/design/search/search-panel'
import { SearchSection } from '@/components/design/search/search-section'
import { EmptyState } from '@/components/design/ui/empty-state'
import { Tabs } from '@/components/design/ui/tabs'
import { readFailure } from '@/components/feed/read-failure'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { Pulled } from '@/components/islands/pulled'
import { ContentReveal } from '@/components/motion/transitions'
import {
  SearchCommunityRows,
  SearchList,
  SearchPersonRows,
  SearchPostRows,
} from '@/components/search/search-rows'
import { communityName } from '@/lib/format'
import { optionalRead } from '@/lib/reddit/optional-read'
import {
  searchAll,
  searchCommunityPosts,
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
  prevHref,
  searchTab,
  SEARCH_TABS,
  type FeedQuery,
  type HrefQuery,
  type SearchTab,
} from '@/lib/url-state'
import type { ListItem, MultiView, SubredditView } from '@/lib/view-models'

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

export async function readResults(
  q: string,
  tab: SearchTab,
  query: FeedQuery,
  community?: string,
): Promise<Found> {
  // One community's search has posts only.
  if (community) {
    const page = await searchCommunityPosts(community, q, query)
    return { tab: 'posts', posts: page.items, after: page.after }
  }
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
  blurNsfw,
  communities,
  people,
  q,
}: {
  blurNsfw: boolean
  communities: SubredditView[]
  people: SubredditView[]
  q: string
}) {
  if (communities.length === 0 && people.length === 0) return null
  return (
    <SearchPanel>
      {communities.length > 0 ? (
        <SearchPanelGroup
          label="Related communities"
          moreHref={tabHref(q, 'communities')}
          moreLabel="See more communities"
          title="Communities"
        >
          <SearchCommunityRows blurNsfw={blurNsfw} items={communities} panel />
        </SearchPanelGroup>
      ) : null}
      {people.length > 0 ? (
        <SearchPanelGroup
          moreHref={tabHref(q, 'people')}
          moreLabel="See more profiles"
          title="People"
        >
          <SearchPersonRows blurNsfw={blurNsfw} items={people} panel />
        </SearchPanelGroup>
      ) : null}
    </SearchPanel>
  )
}

/** The panel's people come from their own request, so the results never wait for them; if it fails they are left out. */
async function PanelWithPeople({
  blurNsfw,
  communities,
  q,
}: {
  blurNsfw: boolean
  communities: SubredditView[]
  q: string
}) {
  const people = await optionalRead('search-people-preview', () => searchPeoplePreview(q), [])
  return <PanelContents blurNsfw={blurNsfw} communities={communities} people={people} q={q} />
}

/** `community` limits the search to one community's posts, with no tabs. */
export async function SearchResults({
  community,
  searchParams,
}: Pick<PageProps<'/search'>, 'searchParams'> & { community?: string }) {
  const params = await searchParams
  const q = parseText(params.q)
  if (!q) {
    if (community) {
      return (
        <EmptyState title={`Search in ${communityName(community)}`}>
          Type a word or topic to find posts in this community.
        </EmptyState>
      )
    }
    return (
      <EmptyState title="Find communities, people, and posts">
        Search by name or topic, like &quot;typescript&quot; or &quot;houseplants&quot;.
      </EmptyState>
    )
  }

  const query = parseFeedQuery(params, SORTS)
  const tab = community ? 'posts' : searchTab(params.tab, query.after ?? query.before)
  let found: Found
  try {
    found = await readResults(q, tab, query, community)
  } catch (error) {
    return readFailure(error, community)
  }
  const request = { type: 'search', q, tab, query, community } as const
  const { blurNsfw } = await getSettings()
  return (
    <div className={styles.layout}>
      <Pulled request={request}>{await drawResults(request, found)}</Pulled>
      {found.tab === 'all' && !query.after && !query.before ? (
        <div className={styles.side}>
          <Suspense
            fallback={
              <PanelContents
                blurNsfw={blurNsfw}
                communities={found.communities}
                people={[]}
                q={q}
              />
            }
          >
            <PanelWithPeople blurNsfw={blurNsfw} communities={found.communities} q={q} />
          </Suspense>
        </div>
      ) : null}
    </div>
  )
}

/** The results column: the server renders draw it, and so does a pull to refresh. */
export async function drawResults(
  { q, tab, query, community }: { q: string; tab: SearchTab; query: FeedQuery; community?: string },
  found: Found,
) {
  const shownPosts = found.tab === 'all' || found.tab === 'posts'
  const [{ blurNsfw }, now] = await Promise.all([getSettings(), shownPosts ? requestTime() : 0])

  const base = community ? `/r/${community}/search` : '/search'
  const extra: HrefQuery = { q, tab: community || tab === 'all' ? null : tab }
  const { after } = found
  const first = firstOf(found)
  const empty = isEmpty(found) && !after
  const cursor = query.after ?? query.before ?? 'first'
  const hasPrevious = pageOffset(query) > 0
  // An empty page with a cursor has no row to anchor Previous to, so it goes back to the start.
  const previous = !hasPrevious
    ? null
    : first
      ? prevHref(base, query, first, 'new', extra)
      : prevHref(base, { ...query, after: null, before: null, count: 0 }, '', 'new', extra)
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
            href={nextHref(base, query, after, 'new', extra)}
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
    <div className={styles.results}>
      {community ? null : (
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
      )}
      {/* The rows' titles are h3, and only the All tab's sections have a heading above them. */}
      {empty || found.tab === 'all' ? null : <h2 className="visually-hidden">{LABELS[tab]}</h2>}
      <div className={styles.found}>
        <ContentReveal contentKey={`${community}:${q}:${tab}:${cursor}`}>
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
                  <SearchCommunityRows blurNsfw={blurNsfw} items={communities} />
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
                <SearchCommunityRows blurNsfw={blurNsfw} items={found.rows} multis={found.multis} />
              ) : (
                <SearchPersonRows blurNsfw={blurNsfw} items={found.rows} />
              )}
            </SearchList>
          )}
        </ContentReveal>
        {empty ? null : after ? (
          <InfiniteFeed
            base={base}
            defaultSort="new"
            extra={extra}
            key={`${community}:${q}:${tab}:${cursor}:${blurNsfw}`}
            request={{
              source: { type: 'search', q, tab, community },
              sort: query.sort,
              t: query.t,
              after,
              count: pageOffset(query) + PAGE_SIZE,
              shown:
                found.tab === 'all' || found.tab === 'posts'
                  ? found.posts.map((item) =>
                      item.kind === 'post' ? item.post.fullname : item.comment.fullname,
                    )
                  : found.rows.map((row) => row.fullname),
            }}
          />
        ) : (
          <FeedMore state="end" />
        )}
      </div>
      {previous ? nav : after ? <noscript>{nav}</noscript> : null}
    </div>
  )
}
