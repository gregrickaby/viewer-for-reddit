import { Suspense, type ReactNode } from 'react'

import { NavList, type NavRow, type NavSection } from '@/components/design/shell/nav-list'
import { Sidebar } from '@/components/design/shell/sidebar'
import { rateLimited } from '@/components/feed/read-failure'
import { CommunityIcons } from '@/components/islands/community-icons'
import { FeedError } from '@/components/islands/feed-error'
import { SidebarNav } from '@/components/islands/sidebar-nav'
import { SidebarToggle } from '@/components/islands/sidebar-toggle'
import { getUsername } from '@/lib/auth/session'
import { RedditRateLimitError } from '@/lib/reddit/errors'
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
  { href: '/saved', icon: 'saved', label: 'Saved' },
]

const TOP_HREFS = TOP_ROWS.map((row) => row.href)

/** Goes to the new feed form on the custom feeds page. */
const CREATE_FEED: NavRow = { href: '/multis#new-feed', icon: 'add', label: 'Create Custom Feed' }
const MANAGE_FEEDS: NavRow = { href: '/multis', icon: 'settings', label: 'Manage custom feeds' }
const MANAGE_COMMUNITIES: NavRow = {
  href: '/subreddits',
  icon: 'settings',
  label: 'Manage communities',
}

/** Rows never marked here: the top rows' own list marks them, and a Create or Manage row isn't a place. */
const NOT_CURRENT = [...TOP_HREFS, CREATE_FEED.href, MANAGE_FEEDS.href, MANAGE_COMMUNITIES.href]

const NO_SECTIONS: NavSection[] = []

/** Alphabetical for a reader: case doesn't count, and `feed2` comes before `feed10`. */
const ALPHABETICAL = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

function byLabel(rows: NavRow[]): NavRow[] {
  return rows.toSorted((a, b) => ALPHABETICAL.compare(a.label, b.label))
}

/**
 * The sidebar. The top rows render at once; the viewer's custom feeds, communities and followed
 * people stream in behind their own boundary. The row for the page being shown follows the address, in the browser.
 *
 * @summary the sidebar's rows, custom feeds, communities and people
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
    <Sidebar id={id} toggle={<SidebarToggle controls={id} />}>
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

/**
 * Custom Feeds, Communities and People, or nothing signed out. A rate limit is drawn here, where
 * its wait is known; any other failed read reaches the `FeedError`.
 */
async function SidebarLists({ path }: { path?: string }) {
  const username = await getUsername()
  if (!username) return null

  let subscriptions: SubredditView[]
  let multis: MultiView[]
  try {
    ;[subscriptions, multis] = await Promise.all([getMySubscriptions(), getMyMultis()])
  } catch (error) {
    // Drawn on the server: production redacts an error that reaches a boundary.
    if (error instanceof RedditRateLimitError) return rateLimited(error)
    handleReadError(error)
    return null
  }

  const blurNsfw =
    [...multis, ...subscriptions].some((entry) => entry.nsfw) && (await getSettings()).blurNsfw
  const sections: NavSection[] = [
    {
      open: true,
      rows: [
        CREATE_FEED,
        ...byLabel(
          multis.map((multi) => ({
            href: multi.href,
            label: multi.displayName,
            src: multi.icon,
            blurred: blurNsfw && multi.nsfw,
          })),
        ),
        MANAGE_FEEDS,
      ],
      title: 'Custom Feeds',
    },
    {
      open: true,
      rows: [
        MANAGE_COMMUNITIES,
        ...byLabel(
          subscriptions
            .filter((entry) => entry.kind === 'community')
            .map((community) => ({
              color: community.color,
              href: community.href,
              label: `r/${community.name}`,
              src: community.icon,
              blurred: blurNsfw && community.nsfw,
            })),
        ),
      ],
      title: 'Communities',
    },
    {
      open: true,
      rows: byLabel(
        subscriptions
          .filter((entry) => entry.kind === 'user')
          .map((person) => ({
            href: person.href,
            icon: 'you' as const,
            label: `u/${person.name}`,
            src: person.icon,
            blurred: blurNsfw && person.nsfw,
          })),
      ),
      title: 'People',
    },
  ]

  const icons = subscriptions.flatMap(({ icon, kind, name, nsfw }) =>
    kind === 'community' && icon ? [{ name, icon, blurred: blurNsfw && nsfw }] : [],
  )

  return (
    <>
      <CommunityIcons communities={icons} />
      <Suspense fallback={<NavList leadingDivider rows={[]} sections={sections} />}>
        <SidebarNav
          filter={{ keep: MANAGE_COMMUNITIES.href, section: 'Communities' }}
          ignore={NOT_CURRENT}
          leadingDivider
          path={path}
          rows={[]}
          sections={sections}
        />
      </Suspense>
    </>
  )
}
