import type { Route } from 'next'
import Link from 'next/link'
import { useId } from 'react'

import { LinkPendingHint } from '@/components/islands/link-pending-hint'
import {
  SORT_LABELS,
  sortHref,
  RANGE_LABELS,
  SWITCHER_FEEDS,
  TIME_RANGES,
  usesTimeRange,
  type FeedQuery,
  type FeedSort,
  type HrefQuery,
} from '@/lib/url-state'

import styles from './feed.module.css'

/**
 * Sort tabs are links, so every sort has a URL. Each carries a
 * `LinkPendingHint`, so the list dims while the next sort loads instead of
 * flashing a skeleton. The time range shows for Top and Controversial; Compact
 * shows it always, as a clock segment whose ranges switch to Top. On the feeds
 * the phone switcher covers, `data-switcher-feed` lets each layout hide the row.
 */
export function SortTabs({
  base,
  sorts,
  query,
  extra,
}: {
  base: string
  sorts: readonly FeedSort[]
  query: FeedQuery
  /** Other URL state to keep, such as a profile tab. */
  extra?: HrefQuery
}) {
  const defaultSort = sorts[0]!
  // Unique per instance: Activity keeps earlier routes mounted (hidden) with their own menus.
  const menuId = useId()
  const timed = usesTimeRange(query.sort)
  const rangeSort = timed ? query.sort : 'top'
  return (
    <div
      className={styles.toolbar}
      data-switcher-feed={SWITCHER_FEEDS.includes(base) ? '' : undefined}
    >
      <nav aria-label="Sort posts" className={styles.tabs}>
        {sorts.map((sort) => (
          <Link
            aria-current={sort === query.sort ? 'page' : undefined}
            className={styles.tab}
            data-sort={sort}
            href={sortHref(base, sort, query.t, defaultSort, extra) as Route}
            key={sort}
          >
            {SORT_LABELS[sort]}
            <LinkPendingHint />
          </Link>
        ))}
      </nav>
      {sorts.includes(rangeSort) ? (
        <>
          <button
            aria-label={`Time range, ${RANGE_LABELS[query.t]}`}
            className={styles.rangeButton}
            data-idle={timed ? undefined : ''}
            popoverTarget={menuId}
            type="button"
          >
            <svg
              aria-hidden="true"
              className={styles.clock}
              focusable="false"
              height="18"
              viewBox="0 0 20 20"
              width="18"
            >
              <circle cx="10" cy="10" r="7" />
              <path d="M10 6v4l2.5 2.5" />
            </svg>
            <span className={styles.rangeLabel}>{RANGE_LABELS[query.t]}</span>
            <span aria-hidden="true" className={styles.rangeLabel}>
              ▾
            </span>
          </button>
          {/* Keyed by the range: choosing one remounts the menu, so it closes after navigating. */}
          <div className={styles.menu} id={menuId} key={query.t} popover="auto">
            <ul role="list">
              {TIME_RANGES.map((range) => (
                <li key={range}>
                  <Link
                    aria-current={timed && range === query.t ? 'page' : undefined}
                    className={styles.menuItem}
                    href={sortHref(base, rangeSort, range, defaultSort, extra) as Route}
                  >
                    {RANGE_LABELS[range]}
                    <LinkPendingHint />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  )
}

export function SortTabsSkeleton() {
  return (
    <div aria-hidden="true" className={styles.toolbar}>
      <span className={`skeleton ${styles.tabsSkeleton}`} />
    </div>
  )
}
