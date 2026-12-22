import { Suspense, type ReactNode } from 'react'

import { NavList, type NavRow, type NavSection } from '@/components/design/shell/nav-list'
import { Sidebar } from '@/components/design/shell/sidebar'
import { FeedError } from '@/components/islands/feed-error'
import { SidebarNav } from '@/components/islands/sidebar-nav'
import { getUsername } from '@/lib/auth/session'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMyMultis, getMySubscriptions } from '@/lib/reddit/reads'
import { getSettings } from '@/lib/settings'
import type { MultiView, SubredditView } from '@/lib/view-models'

/** The sidebar's id: the header's Menu button points at it. */
export const SIDEBAR_ID = 'app-sidebar'

const TOP_ROWS: NavRow[] = [
  { href: '/home', icon: 'home', label: 'Home' },
  { href: '/r/popular', icon: 'popular', label: 'Popular' },
  { href: '/r/all', icon: 'all', label: 'All' },
]

const TOP_HREFS = TOP_ROWS.map((row) => row.href)

const NO_SECTIONS: NavSection[] = []

/**
 * The sidebar. The top rows render at once; the viewer's custom feeds and communities stream in
 * behind their own boundary. The row for the page being shown follows the address, in the browser.
 *
 * @summary the sidebar's rows, custom feeds and communities
 */
export function AppSidebar({
  footer,
  id = SIDEBAR_ID,
  path,
}: {
  /** Links under the lists. */
  footer?: ReactNode
  id?: string
  /** Stands in for the page's address when deciding which row is current. */
  path?: string
}) {
  return (
    <Sidebar id={id}>
      <Suspense fallback={<NavList rows={TOP_ROWS} sections={NO_SECTIONS} />}>
        <SidebarNav path={path} rows={TOP_ROWS} sections={NO_SECTIONS} />
      </Suspense>
      <FeedError title="Couldn't load your communities">
        <Suspense fallback={null}>
          <SidebarLists path={path} />
        </Suspense>
      </FeedError>
      {footer}
    </Sidebar>
  )
}

/** Custom Feeds and Communities, or nothing signed out. A failed read reaches the `FeedError`. */
async function SidebarLists({ path }: { path?: string }) {
  const username = await getUsername()
  if (!username) return null

  let subscriptions: SubredditView[]
  let multis: MultiView[]
  try {
    ;[subscriptions, multis] = await Promise.all([getMySubscriptions(), getMyMultis()])
  } catch (error) {
    handleReadError(error)
    return null
  }

  const blurNsfw =
    [...multis, ...subscriptions].some((entry) => entry.nsfw) && (await getSettings()).blurNsfw
  const sections: NavSection[] = [
    {
      open: true,
      rows: multis.map((multi) => ({
        href: multi.href,
        label: multi.displayName,
        src: multi.icon,
        blurred: blurNsfw && multi.nsfw,
      })),
      title: 'Custom Feeds',
    },
    {
      open: true,
      rows: subscriptions
        .filter((entry) => entry.kind === 'community')
        .map((community) => ({
          color: community.color,
          href: community.href,
          label: `r/${community.name}`,
          src: community.icon,
          blurred: blurNsfw && community.nsfw,
        })),
      title: 'Communities',
    },
  ]

  return (
    <Suspense fallback={<NavList leadingDivider rows={[]} sections={sections} />}>
      <SidebarNav ignore={TOP_HREFS} leadingDivider path={path} rows={[]} sections={sections} />
    </Suspense>
  )
}
