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

/**
 * Which tab a path belongs to. Popular and All sit beside Home in the feed
 * switcher, so they count as Home; any other community counts as Subreddits.
 */
function sectionOf(pathname: string): Section | null {
  if (pathname === '/home' || pathname === '/r/popular' || pathname === '/r/all') return 'home'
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
  // A cursor page is deeper in the section, so its tab goes back to page one.
  const paged = params.has('after') || params.has('before')
  return <TabBarNav current={sectionOf(pathname)} pathname={paged ? null : pathname} />
}

export function TabBarNav({
  current,
  pathname = null,
}: {
  current: Section | null
  pathname?: string | null
}) {
  function toTop(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: calm ? 'instant' : 'smooth' })
  }

  return (
    <nav aria-label="Sections" className={styles.bar}>
      {TABS.map((tab) => (
        <Link
          aria-current={tab.id === current ? (pathname === tab.href ? 'page' : 'true') : undefined}
          className={styles.tab}
          href={tab.href}
          key={tab.id}
          onClick={pathname === tab.href ? toTop : undefined}
        >
          <svg aria-hidden="true" focusable="false" height="24" viewBox="0 0 20 20" width="24">
            {tab.icon}
          </svg>
          <span className={styles.label}>{tab.label}</span>
        </Link>
      ))}
    </nav>
  )
}
