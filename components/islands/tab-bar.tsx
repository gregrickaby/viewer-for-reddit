'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import type { MouseEvent, ReactNode } from 'react'

import styles from './tab-bar.module.css'

type Section = 'home' | 'subreddits' | 'search' | 'saved' | 'settings'

const TABS: Array<{ id: Section; href: Route; label: string; icon: ReactNode }> = [
  {
    id: 'home',
    href: '/home',
    label: 'Home',
    icon: <path d="M3.5 9.5 10 4l6.5 5.5V16h-4.5v-4h-4v4H3.5z" />,
  },
  {
    id: 'subreddits',
    href: '/subreddits' as Route,
    label: 'Subreddits',
    icon: (
      <>
        <rect height="5" rx="1.5" width="5" x="3.5" y="3.5" />
        <rect height="5" rx="1.5" width="5" x="11.5" y="3.5" />
        <rect height="5" rx="1.5" width="5" x="3.5" y="11.5" />
        <rect height="5" rx="1.5" width="5" x="11.5" y="11.5" />
      </>
    ),
  },
  {
    id: 'search',
    href: '/search' as Route,
    label: 'Search',
    icon: (
      <>
        <circle cx="9" cy="9" r="5" />
        <path d="m13 13 3.5 3.5" />
      </>
    ),
  },
  { id: 'saved', href: '/saved' as Route, label: 'Saved', icon: <path d="M5 3h10v14l-5-4-5 4z" /> },
  {
    id: 'settings',
    href: '/settings' as Route,
    label: 'Settings',
    icon: (
      <>
        <circle cx="10" cy="10" r="2.5" />
        <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" />
      </>
    ),
  },
]

/** Home's feeds: Popular and All sit beside Home in the feed switcher. */
const HOME_FEEDS = ['/home', '/r/popular', '/r/all']

/** Query keys that mark a later page of a listing. */
const CURSOR_KEYS = ['after', 'before', 'count']

/** Which tab a path belongs to; a community other than Home's feeds counts as Subreddits. */
function sectionOf(pathname: string): Section | null {
  if (HOME_FEEDS.includes(pathname)) return 'home'
  if (pathname === '/subreddits' || pathname.startsWith('/r/')) return 'subreddits'
  if (pathname === '/search') return 'search'
  if (pathname === '/saved') return 'saved'
  if (pathname === '/settings') return 'settings'
  return null
}

/**
 * The phone tab bar: the five sections, with the current one marked. As in iOS
 * apps, a tab returns to its section's first page from deeper in it (a
 * community, a post, or a later page of the feed), and scrolls to the top when
 * already there. The shell renders `TabBarNav` with nothing marked until this
 * hydrates.
 */
export function TabBar() {
  const pathname = usePathname()
  const params = useSearchParams()
  const current = sectionOf(pathname)
  const own =
    current === 'home'
      ? HOME_FEEDS.includes(pathname)
      : TABS.some((tab) => tab.id === current && tab.href === pathname)
  if (!own) return <TabBarNav current={current} />
  // On the section's own page: page one keeps the sort or the search query.
  const rest = new URLSearchParams(params)
  for (const key of CURSOR_KEYS) rest.delete(key)
  const query = rest.toString()
  const here = {
    href: (query ? `${pathname}?${query}` : pathname) as Route,
    top: !params.has('after') && !params.has('before'),
  }
  return <TabBarNav current={current} here={here} />
}

/**
 * `here` is the current tab's own page one, when the reader is on it (`top`)
 * or on a later page of it; without it the current tab links to its section.
 */
export function TabBarNav({
  current,
  here = null,
}: {
  current: Section | null
  here?: { href: Route; top: boolean } | null
}) {
  function toTop(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: calm ? 'instant' : 'smooth' })
  }

  return (
    <nav aria-label="Sections" className={styles.bar}>
      {TABS.map((tab) => {
        const mine = tab.id === current
        const top = mine && here?.top === true
        return (
          <Link
            aria-current={mine ? (top ? 'page' : 'true') : undefined}
            className={styles.tab}
            href={(mine && here?.href) || tab.href}
            key={tab.id}
            onClick={top ? toTop : undefined}
          >
            <svg aria-hidden="true" focusable="false" height="24" viewBox="0 0 20 20" width="24">
              {tab.icon}
            </svg>
            <span className={styles.label}>{tab.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
