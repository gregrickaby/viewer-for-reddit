import type { Viewport } from 'next'

import { HomeFeed } from '@/components/feed/home-feed'
import { AppBottomBar } from '@/components/shell/app-bottom-bar'
import { AppHeader } from '@/components/shell/app-header'
import { AppSidebar } from '@/components/shell/app-sidebar'

import styles from './design.module.css'
import { requireDevelopment } from './dev-only'

/** Lets the page draw under an iPhone's notch in landscape. The root's theme color stays. */
export const viewport: Viewport = { viewportFit: 'cover' }

const SIDEBAR_ID = 'design-sidebar'

/**
 * Today's Home feed in the redesign's components, for trying them outside Storybook. It is the
 * feed `/home` shows, under the new header, sidebar and bottom tabs.
 */
export default function DesignPage({ searchParams }: PageProps<'/design'>) {
  requireDevelopment()
  return (
    <>
      <AppHeader brandHref="/" sidebarId={SIDEBAR_ID} />
      <div className={styles.layout}>
        <AppSidebar id={SIDEBAR_ID} path="/home" />
        <div className={styles.page}>
          <HomeFeed base="/design" idPrefix="design" searchParams={searchParams} />
        </div>
      </div>
      <AppBottomBar path="/home" />
    </>
  )
}
