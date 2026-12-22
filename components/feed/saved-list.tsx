import { FeedMore } from '@/components/design/feed/feed-more'
import { EmptyState } from '@/components/design/ui/empty-state'
import { ActivityList } from '@/components/feed/activity-list'
import styles from '@/components/feed/listing-feed.module.css'
import { readFailure } from '@/components/feed/read-failure'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { Pulled } from '@/components/islands/pulled'
import { ContentReveal } from '@/components/motion/transitions'
import { getSaved } from '@/lib/reddit/people'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import {
  feedKey,
  nextHref,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  pick,
  prevHref,
  SAVED_TYPES,
  type FeedQuery,
  type SavedType,
} from '@/lib/url-state'
import type { ListItem, Page } from '@/lib/view-models'

/** Saved items have no sort; this only fills `FeedQuery`. */
const SORTS = ['new'] as const
const BASE = '/saved'

function fullnameOf(item: ListItem): string {
  return item.kind === 'post' ? item.post.fullname : item.comment.fullname
}

export async function SavedSection({ searchParams }: Pick<PageProps<'/saved'>, 'searchParams'>) {
  const params = await searchParams
  const filter = pick(SAVED_TYPES, params.type)
  const query = parseFeedQuery(params, SORTS)

  let page: Page<ListItem>
  try {
    page = await getSaved(filter, query)
  } catch (error) {
    return readFailure(error)
  }
  return (
    <Pulled request={{ type: 'saved', filter, query }}>
      {await drawSaved({ filter, query }, page)}
    </Pulled>
  )
}

/** One page of saved items: the server renders draw it, and so does a pull to refresh. */
export async function drawSaved(
  { filter: type, query }: { filter: SavedType; query: FeedQuery },
  page: Page<ListItem>,
) {
  const extra = { type: type === 'all' ? null : type }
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
        {/* A page can be empty and still have a next one, which the feed below loads. */}
        {first ? (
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
        ) : null}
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
              shown: page.items.map(fullnameOf),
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
