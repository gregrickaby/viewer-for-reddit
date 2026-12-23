'use client'

import type { Route } from 'next'
import Link from 'next/link'
import {
  startTransition,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { loadMoreFeed } from '@/app/actions/feed'
import { FeedMore } from '@/components/design/feed/feed-more'
import results from '@/components/design/search/search-section.module.css'
import { Button } from '@/components/design/ui/button'
import activity from '@/components/feed/activity-list.module.css'
import styles from '@/components/feed/feed.module.css'
import home from '@/components/feed/home-posts.module.css'
import { useCountdown } from '@/components/islands/hooks/use-countdown'
import { useFeedSpot } from '@/components/islands/hooks/use-feed-spot'
import { Rendered } from '@/components/islands/kept'
import { LinkPendingHint } from '@/components/islands/link-pending-hint'
import { useNoteLaterPages, usePullCount } from '@/components/islands/pulled'
import type { ActionError } from '@/lib/actions/result'
import { listKind, MAX_SHOWN, type MoreFeedRequest } from '@/lib/feed/feed-more'
import { countdownTime } from '@/lib/format'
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
 * (`useFeedSpot`). A pull to refresh drops the appended pages, which belonged to the old first
 * page. Without JavaScript the page's Next link works instead.
 */
export function InfiniteFeed({ request, base, defaultSort, extra }: Props) {
  const [pages, setPages] = useState<ReactNode[]>([])
  /** The fullnames of the appended pages. */
  const [appendedNames, setNames] = useState<string[]>([])
  // Undefined until a page is appended: the first page's own cursor, which a refresh can change.
  const [appendedAfter, setCursor] = useState<string | null | undefined>(undefined)
  const cursor = appendedAfter === undefined ? request.after : appendedAfter
  const [status, setStatus] = useState<Status>('idle')
  /** Why loading stopped for good, when the reader's session ended. */
  const [signedOut, setSignedOut] = useState<string>()
  /** Reddit's or the server's reason for the last failure, such as how long to wait. */
  const [reason, setReason] = useState<string>()
  /** A rate limit's wait. Loading stays off until the reader tries again after it. */
  const [wait, setWait] = useState<ActionError['wait']>()
  const left = useCountdown(wait?.seconds ?? 0, wait?.endsAt ?? 0)
  // A pull to refresh drew a new first page: the appended pages belonged to the old one.
  const pulls = usePullCount()
  const [appendedAt, setAppendedAt] = useState(pulls)
  if (appendedAt !== pulls) {
    setAppendedAt(pulls)
    setPages([])
    setNames([])
    setReason(undefined)
    setWait(undefined)
    setCursor(undefined)
    setStatus('idle')
    setSignedOut(undefined)
  }
  /** The newest pull, so a page asked for before it is ignored. */
  const latestPull = useRef(pulls)
  useLayoutEffect(() => {
    latestPull.current = pulls
  }, [pulls])
  const sentinel = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)
  useNoteLaterPages(pages.length > 0)
  const seen = request.count + pages.length * PAGE_SIZE
  const full = pages.length >= MAX_PAGES
  const kind = listKind(request.source)
  // Posts are tall and get flicked past fast. Shorter rows keep the smaller margin, so a
  // short first page doesn't load the second before anyone scrolls.
  const ahead = kind === 'posts' ? 2000 : 1000
  const appended = pages.map((items, index) => (
    <Rendered from={items} key={index}>
      {items}
    </Rendered>
  ))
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
        const asked = latestPull.current
        const shown = [...(request.shown ?? []), ...appendedNames].slice(-MAX_SHOWN)
        loadMoreFeed({
          ...request,
          after: cursor,
          count: seen,
          ...(shown.length && { shown }),
        }).then(
          (result) => {
            if (asked !== latestPull.current) return
            if (!result.ok) {
              if (result.error.code === 'SIGNED_OUT') setSignedOut(result.error.message)
              setReason(result.error.code === 'RATE_LIMITED' ? result.error.message : undefined)
              setWait(result.error.wait)
              return setStatus('error')
            }
            // A transition renders the new page in short slices, so a flick keeps its frames.
            startTransition(() => {
              setPages((current) => [...current, result.data.items])
              setNames((current) => [...current, ...(result.data.names ?? [])])
              setCursor(result.data.after)
              setStatus('idle')
            })
          },
          // A dropped connection rejects instead of returning an error result.
          () => {
            if (asked !== latestPull.current) return
            setReason(undefined)
            setWait(undefined)
            setStatus('error')
          },
        )
      },
      { rootMargin: `0px 0px ${ahead}px 0px` },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [ahead, appendedNames, cursor, full, seen, status, request, restoring])

  return (
    <>
      {pages.length === 0 ? null : kind === 'rows' ? (
        <ul className={results.list} data-later-page="" role="list">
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
                  ? styles.posts
                  : activity.list
          }
          data-later-page=""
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
              signedOut ? null : (
                <Button
                  aria-disabled={left > 0 || undefined}
                  data-waiting={left > 0 || undefined}
                  onClick={() => {
                    if (left > 0) return
                    sentinel.current?.focus({ preventScroll: true })
                    setStatus('idle')
                  }}
                  size="lg"
                >
                  Try again
                </Button>
              )
            }
            detail={
              wait && (left > 0 ? `Try again in ${countdownTime(left)}.` : 'You can try again now.')
            }
            error={wait ? 'Reddit is rate-limiting us.' : (signedOut ?? reason)}
            notice={wait && left === 0 ? 'You can try again now.' : undefined}
            state={status}
          />
        </div>
      ) : (
        <FeedMore state="end" />
      )}
    </>
  )
}
