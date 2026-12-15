'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'

import {
  HOME_SORTS,
  LISTING_SORTS,
  parseFeedQuery,
  SORT_LABELS,
  sortHref,
  type FeedSort,
} from '@/lib/url-state'

import styles from './feed-switcher.module.css'

const FEEDS: readonly { href: string; label: string; sorts: readonly FeedSort[] }[] = [
  { href: '/home', label: 'Home', sorts: HOME_SORTS },
  { href: '/r/popular', label: 'Popular', sorts: LISTING_SORTS },
  { href: '/r/all', label: 'All', sorts: LISTING_SORTS },
]

const MENU_ID = 'feed-switcher'

/**
 * Full Bleed's "Home / Best" control in the phone top bar: names the feed and
 * its sort, and opens a popover to switch either. Only on the three main feeds;
 * elsewhere, and before it hydrates, the header keeps its search field.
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
      <button className={styles.trigger} popoverTarget={MENU_ID} type="button">
        <span>{feed.label}</span>
        <span aria-hidden="true" className={styles.separator}>
          /
        </span>
        <span className={styles.sort}>{SORT_LABELS[query.sort]}</span>
        <svg aria-hidden="true" focusable="false" height="12" viewBox="0 0 20 20" width="12">
          <path d="M5 8l5 5 5-5" />
        </svg>
      </button>
      <div className={styles.menu} id={MENU_ID} popover="auto">
        <nav aria-label="Feed and sort" className={styles.nav}>
          <p className={styles.heading}>Feed</p>
          <ul className={styles.list}>
            {FEEDS.map((item) => (
              <li key={item.href}>
                <Link
                  aria-current={item === feed ? 'page' : undefined}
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
        </nav>
      </div>
    </div>
  )
}
