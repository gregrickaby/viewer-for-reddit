import { Suspense } from 'react'

import { NavList, type NavRow, type NavSection } from '@/components/design/nav-list'
import { Sidebar } from '@/components/design/sidebar'
import { getUsername } from '@/lib/auth/session'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMyMultis, getMySubscriptions } from '@/lib/reddit/reads'
import type { MultiView, SubredditView } from '@/lib/view-models'

const TOP_ROWS: NavRow[] = [
  { current: true, href: '/home', icon: 'home-filled', label: 'Home' },
  { href: '/r/popular', icon: 'popular', label: 'Popular' },
  { href: '/r/all', icon: 'all', label: 'All' },
]

const NO_SECTIONS: NavSection[] = []

/**
 * The design page's sidebar. The top rows render at once; the viewer's custom feeds and
 * communities stream in behind their own boundary.
 *
 * @summary the design page's sidebar
 */
export function DesignSidebar() {
  return (
    <Sidebar id="design-sidebar">
      <NavList rows={TOP_ROWS} sections={NO_SECTIONS} />
      <Suspense fallback={null}>
        <DesignSidebarLists />
      </Suspense>
    </Sidebar>
  )
}

/** Custom Feeds and Communities, or nothing signed out or when Reddit can't be reached. */
async function DesignSidebarLists() {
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

  const sections: NavSection[] = [
    {
      open: true,
      rows: multis.map((multi) => ({
        href: multi.href,
        label: multi.displayName,
        src: multi.icon,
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
        })),
      title: 'Communities',
    },
  ]

  return <NavList leadingDivider rows={[]} sections={sections} />
}
