import type { Metadata, Route } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'

import { Logo } from '@/components/brand/logo'
import { HoverCardRoot } from '@/components/hover-card/hover-card-root'
import { FeedSwitcher } from '@/components/islands/feed-switcher'
import { PopoverDismiss } from '@/components/islands/popover-dismiss'
import { ScrollRestore } from '@/components/islands/scroll-restore'
import { ScrollToTop } from '@/components/islands/scroll-to-top'
import { SectionError } from '@/components/islands/section-error'
import { SiteSearchFallback, SiteSearchInput } from '@/components/islands/site-search-input'
import { TabBar, TabBarNav } from '@/components/islands/tab-bar'
import { Toaster } from '@/components/islands/toaster'
import { MoreButton } from '@/components/shell/more-button'
import { MoreMenu } from '@/components/shell/more-menu'
import { SettingsMenu, SettingsMenuSkeleton } from '@/components/shell/settings-menu'
import {
  SidebarFeeds,
  SidebarLists,
  SidebarSiteLinks,
  SidebarSkeleton,
} from '@/components/shell/sidebar'
import { UserMenu, UserMenuSkeleton } from '@/components/shell/user-menu'
import { SITE } from '@/lib/site'

import styles from './layout.module.css'

/** Signed-in pages are one person's Reddit: nothing here belongs in a search index. */
export const metadata: Metadata = { robots: { index: false, follow: false } }

/**
 * Link prefetches into the shell come from static output, so a sidebar full of
 * links doesn't render the session-dependent menus once per link on the server.
 */
export const ensureStatic = 'shell'

/**
 * The signed-in shell. The header and nav frame prerender;
 * the user menu and sidebar lists stream in behind their own boundaries.
 * The sidebar is one element: a static column on wide screens and a
 * `popover` drawer on narrow ones, so it needs no JavaScript either way.
 * Phones also get a tab bar, except in Compact.
 */
export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <button
          aria-label="Open navigation"
          className={styles.menuButton}
          popoverTarget="app-nav"
          type="button"
        >
          <svg aria-hidden="true" focusable="false" height="20" viewBox="0 0 20 20" width="20">
            <path d="M3 5h14M3 10h14M3 15h14" />
          </svg>
        </button>
        <Suspense fallback={null}>
          <FeedSwitcher />
        </Suspense>
        {/* The name beside the bar is decoration: the logo inside the bar is the home link. */}
        <Link aria-hidden="true" className={styles.brand} href="/home" tabIndex={-1}>
          <Logo mark={false} withWordmark="wide" />
        </Link>
        <form action="/search" className={styles.search} method="get" role="search">
          <label className="visually-hidden" htmlFor="site-search">
            Search Reddit
          </label>
          <div className={styles.field}>
            <Link aria-label={`${SITE.name} home`} className={styles.searchLogo} href="/home">
              <Logo size={28} />
            </Link>
            <Suspense fallback={<SiteSearchFallback className={styles.searchInput} />}>
              <SiteSearchInput className={styles.searchInput} />
            </Suspense>
          </div>
        </form>
        {/* Phones: search moves to an icon where the feed switcher takes the bar. */}
        <Link aria-label="Search" className={styles.searchIcon} href={'/search' as Route}>
          <svg aria-hidden="true" focusable="false" height="22" viewBox="0 0 20 20" width="22">
            <circle cx="9" cy="9" r="5.5" />
            <path d="m13 13 4 4" />
          </svg>
        </Link>
        <div className={styles.actions}>
          <Suspense fallback={<SettingsMenuSkeleton />}>
            <SettingsMenu />
          </Suspense>
          <Suspense fallback={<UserMenuSkeleton />}>
            <UserMenu />
          </Suspense>
        </div>
        <MoreButton />
      </header>
      <Suspense fallback={null}>
        <MoreMenu />
      </Suspense>

      <aside aria-label="Navigation" className={styles.sidebar} id="app-nav" popover="auto">
        <SidebarFeeds />
        <SectionError title="Couldn't load your communities">
          <Suspense fallback={<SidebarSkeleton />}>
            <SidebarLists />
          </Suspense>
        </SectionError>
        <SidebarSiteLinks />
      </aside>

      <main className={styles.main}>{children}</main>
      <Suspense fallback={<TabBarNav current={null} />}>
        <TabBar />
      </Suspense>
      <ScrollToTop />
      <Toaster />
      <Suspense fallback={null}>
        <HoverCardRoot />
      </Suspense>
      <Suspense fallback={null}>
        <PopoverDismiss />
        <ScrollRestore />
      </Suspense>
    </div>
  )
}
