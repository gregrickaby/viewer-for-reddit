'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { Fragment, startTransition, useEffect, useRef, useState, type ReactNode } from 'react'

import { loadMoreFeed } from '@/app/actions/feed'
import { Button } from '@/components/design/button'
import { FeedMore } from '@/components/design/feed-more'
import results from '@/components/design/search-section.module.css'
import styles from '@/components/feed/feed.module.css'
import home from '@/components/feed/home-posts.module.css'
import { LinkPendingHint } from '@/components/islands/link-pending-hint'
import { useFeedSpot } from '@/components/islands/use-feed-spot'
import rows from '@/components/subreddit/subreddit-row.module.css'
import { listKind, type MoreFeedRequest } from '@/lib/feed-more'
import { afterHref, PAGE_SIZE, type FeedSort, type HrefQuery } from '@/lib/url-state'

type Status = 'idle' | 'loading' | 'error'

/**
 * Pages appended before the feed hands off to a real next page. Every post stays in the
 * DOM with its decoded images, and a phone runs out of memory long before a desktop does.
 */
export const MAX_PAGES = 7

interface Props {
  request: MoreFeedRequest
  /** The feed's route and default sort, for the next-page link once the cap is reached. */
  base: string
  defaultSort: FeedSort
  /** Other URL state the next-page link keeps, such as `type`, `tab`, or `q`. */
  extra?: HrefQuery
}

/**
 * Appends the next page when the reader nears the end of a feed. The server
 * renders each page (`loadMoreFeed`); this island only watches a sentinel and
 * places what comes back. `request` holds the first cursor and item count. After
 * `MAX_PAGES` it links to the next page, which starts the feed fresh. On a post
 * feed it also saves the reader's spot, so a reload comes back to it
 * (`useFeedSpot`). Without JavaScript the page's Next link works instead.
 */
export function InfiniteFeed({ request, base, defaultSort, extra }: Props) {
  const [pages, setPages] = useState<ReactNode[]>([])
  const [cursor, setCursor] = useState<string | null>(request.after)
  const [status, setStatus] = useState<Status>('idle')
  const sentinel = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const seen = request.count + pages.length * PAGE_SIZE
  const full = pages.length >= MAX_PAGES
  const kind = listKind(request.source)
  // Posts are tall and get flicked past fast. Shorter rows keep the smaller margin, so a
  // short first page doesn't load the second before anyone scrolls.
  const ahead = kind === 'posts' ? 2000 : 1000
  const appended = pages.map((items, index) => <Fragment key={index}>{items}</Fragment>)
  const restoring = useFeedSpot({
    list,
    enabled: kind === 'posts',
    after: request.after,
    count: request.count,
    href: (after, count) => afterHref(base, request, after, count, defaultSort, extra),
  })

  useEffect(() => {
    const target = sentinel.current
    if (!target || !cursor || full || status !== 'idle') return

    // Loading starts well before the end, so the next page is usually there already.
    const observer = new IntersectionObserver(
      (entries) => {
        if (restoring.current || !entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        setStatus('loading')
        loadMoreFeed({ ...request, after: cursor, count: seen }).then(
          (result) => {
            if (!result.ok) return setStatus('error')
            // A transition renders the new page in short slices, so a flick keeps its frames.
            startTransition(() => {
              setPages((current) => [...current, result.data.items])
              setCursor(result.data.after)
              setStatus('idle')
            })
          },
          // A dropped connection rejects instead of returning an error result.
          () => setStatus('error'),
        )
      },
      { rootMargin: `0px 0px ${ahead}px 0px` },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [ahead, cursor, full, seen, status, request, restoring])

  return (
    <>
      {pages.length === 0 ? null : kind === 'rows' ? (
        <ul
          className={
            request.source.type === 'search' ? results.list : `${rows.list} ${rows.continued}`
          }
          role="list"
        >
          {appended}
        </ul>
      ) : (
        <ol
          className={
            request.source.type === 'search'
              ? results.list
              : request.source.type === 'home'
                ? home.appended
                : kind === 'posts'
                  ? `${styles.items} ${styles.posts}`
                  : styles.items
          }
          ref={list}
          role="list"
        >
          {appended}
        </ol>
      )}
      {cursor && full ? (
        <nav
          aria-label="Pages"
          className={
            request.source.type === 'home'
              ? `${styles.pagination} ${home.pages}`
              : styles.pagination
          }
        >
          <span />
          <Link
            className={styles.pageLink}
            href={afterHref(base, request, cursor, seen, defaultSort, extra) as Route}
            // The same route stays on screen, so Next would keep the reader at the bottom.
            onNavigate={() => window.scrollTo({ top: 0, behavior: 'instant' })}
            rel="next"
          >
            Next page →
            <LinkPendingHint />
          </Link>
        </nav>
      ) : cursor ? (
        // Focusable so Try again, which unmounts with the error, leaves focus in the feed.
        <div className={styles.sentinel} ref={sentinel} tabIndex={-1}>
          <FeedMore
            action={
              <Button
                onClick={() => {
                  sentinel.current?.focus({ preventScroll: true })
                  setStatus('idle')
                }}
                size="lg"
              >
                Try again
              </Button>
            }
            state={status}
          />
        </div>
      ) : (
        <FeedMore state="end" />
      )}
    </>
  )
}
