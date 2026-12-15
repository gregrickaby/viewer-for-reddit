'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'

import {
  HOME_SORTS,
  LISTING_SORTS,
  parseFeedQuery,
  RANGE_LABELS,
  SORT_LABELS,
  sortHref,
  SWITCHER_PATHS,
  TIME_RANGES,
  usesTimeRange,
  type FeedSort,
} from '@/lib/url-state'

import styles from './feed-switcher.module.css'

const FEEDS: readonly { href: string; label: string; sorts: readonly FeedSort[] }[] = [
  { href: SWITCHER_PATHS.home, label: 'Home', sorts: HOME_SORTS },
  { href: SWITCHER_PATHS.popular, label: 'Popular', sorts: LISTING_SORTS },
  { href: SWITCHER_PATHS.all, label: 'All', sorts: LISTING_SORTS },
]

const MENU_ID = 'feed-switcher'

/**
 * The feed and sort control in the phone top bar: Full Bleed centres "Home" over
 * its sort, Grouped shows the sort in a pill, Compact shows "Home" (the
 * `--switcher-*` tokens). It opens a popover to switch the feed, the sort, or the
 * time range. Only on the three main feeds; elsewhere the header keeps its search
 * field.
 */
export function FeedSwitcher() {
  const pathname = usePathname()
  const params = useSearchParams()
  const feed = FEEDS.find((item) => item.href === pathname)
  if (!feed) return null

  const query = parseFeedQuery(Object.fromEntries(params), feed.sorts)
  const defaultSort = feed.sorts[0]!

  // A sort change keeps the pathname, so the shell's `PopoverDismiss` won't close it.
  function close() {
    document.getElementById(MENU_ID)?.hidePopover()
  }

  return (
    <div className={styles.root} data-feed-switcher="">
      <button
        aria-label={`${feed.label} feed, sorted by ${SORT_LABELS[query.sort]}`}
        className={styles.trigger}
        popoverTarget={MENU_ID}
        type="button"
      >
        <span className={styles.feed}>{feed.label}</span>
        <svg
          aria-hidden="true"
          className={styles.chevron}
          focusable="false"
          height="12"
          viewBox="0 0 20 20"
          width="12"
        >
          <path d="M5 8l5 5 5-5" />
        </svg>
        <span className={styles.sort}>{SORT_LABELS[query.sort]}</span>
      </button>
      <div className={styles.menu} id={MENU_ID} popover="auto">
        <nav aria-label="Feed and sort" className={styles.nav}>
          <p className={styles.heading}>Feed</p>
          <ul className={styles.list}>
            {FEEDS.map((item) => (
              <li key={item.href}>
                <Link
                  aria-current={item === feed ? 'true' : undefined}
                  className={styles.link}
                  href={item.href as Route}
                  onClick={close}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <p className={styles.heading}>Sort</p>
          <ul className={styles.list}>
            {feed.sorts.map((sort) => (
              <li key={sort}>
                <Link
                  aria-current={sort === query.sort ? 'page' : undefined}
                  className={styles.link}
                  href={sortHref(feed.href, sort, query.t, defaultSort) as Route}
                  onClick={close}
                >
                  {SORT_LABELS[sort]}
                </Link>
              </li>
            ))}
          </ul>
          {usesTimeRange(query.sort) ? (
            <>
              <p className={styles.heading}>Time</p>
              <ul aria-label="Time" className={styles.list}>
                {TIME_RANGES.map((range) => (
                  <li key={range}>
                    <Link
                      aria-current={range === query.t ? 'page' : undefined}
                      className={styles.link}
                      href={sortHref(feed.href, query.sort, range, defaultSort) as Route}
                      onClick={close}
                    >
                      {RANGE_LABELS[range]}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </nav>
      </div>
    </div>
  )
}
