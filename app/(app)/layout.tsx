import '@/app/styles/design-tokens.css'

import type { Metadata, Viewport } from 'next'
import { Suspense } from 'react'

import { HoverCardRoot } from '@/components/hover-card/hover-card-root'
import { OfflineStatus } from '@/components/islands/offline-notice'
import { PictureViewer } from '@/components/islands/picture-viewer'
import { PopoverDismiss } from '@/components/islands/popover-dismiss'
import { PressAndHold } from '@/components/islands/press-and-hold'
import { PullToRefresh } from '@/components/islands/pull-to-refresh'
import { ScrollRestore } from '@/components/islands/scroll-restore'
import { ScrollToTop } from '@/components/islands/scroll-to-top'
import { Toaster } from '@/components/islands/toaster'
import { AppBottomBar } from '@/components/shell/app-bottom-bar'
import { AppHeader } from '@/components/shell/app-header'
import { AppSidebar } from '@/components/shell/app-sidebar'
import { AppUpdaterGate } from '@/components/shell/app-updater-gate'
import { ShellReader } from '@/components/shell/current-reader'
import { SidebarMore } from '@/components/shell/sidebar-more'

import styles from './layout.module.css'

/** Signed-in pages are one person's Reddit: nothing here belongs in a search index. */
export const metadata: Metadata = { robots: { index: false, follow: false } }

/** Lets the shell draw under an iPhone's notch in landscape. The root's theme color stays. */
export const viewport: Viewport = { viewportFit: 'cover' }

/**
 * Link prefetches into the shell come from static output, so a sidebar full of
 * links doesn't render the session-dependent menus once per link on the server.
 */
export const ensureStatic = 'shell'

/**
 * The signed-in shell. The header, the sidebar's top rows and the bottom tabs prerender; the
 * account button, the gear and the sidebar lists stream in behind their own boundaries. The
 * sidebar is one element: a static column from 1200px and a `popover` panel opened from the
 * header below that, so it needs no JavaScript either way. With script, a button on the column's
 * edge collapses it. A post opened from inside the app
 * renders in the `post` slot, first in `<main>`, over the page it came from.
 */
export default function AppLayout({ children, post }: LayoutProps<'/'>) {
  return (
    <div className={styles.shell}>
      <AppHeader />
      <OfflineStatus />
      <div className={styles.body}>
        <AppSidebar footer={<SidebarMore />} />
        <main className={styles.main}>
          {post}
          {children}
        </main>
      </div>
      <AppBottomBar />
      <ScrollToTop />
      <Toaster />
      <Suspense fallback={null}>
        <AppUpdaterGate />
        <HoverCardRoot />
      </Suspense>
      <Suspense fallback={null}>
        <PopoverDismiss />
        <ScrollRestore />
        <PictureViewer />
        <PullToRefresh />
      </Suspense>
      <PressAndHold />
      <Suspense fallback={null}>
        <ShellReader />
      </Suspense>
    </div>
  )
}
