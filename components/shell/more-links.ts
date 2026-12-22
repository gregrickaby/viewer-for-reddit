import type { NavRow } from '@/components/design/shell/nav-list'
import { SITE } from '@/lib/site'

/**
 * The pages the sidebar's top rows and lists have no row for, in one list: the sidebar's foot
 * shows them as text links on wide screens, and the Communities page shows them as rows on
 * phones, which have no sidebar. About, Donate and GitHub are plain links: the public pages keep
 * their own look, so they load in full instead of through the client router.
 */
export const MORE_ROWS: NavRow[] = [
  { href: '/active', icon: 'new', label: 'Active threads' },
  { href: '/multis', icon: 'communities', label: 'Custom feeds' },
  { href: '/about', icon: 'author', label: 'About', plain: true },
  { href: '/donate', icon: 'best', label: 'Donate', plain: true },
  { href: SITE.links.github, icon: 'external', label: 'GitHub', newTab: true, plain: true },
]

/** Popular and All, which the sidebar already has as top rows. */
export const FEED_ROWS: NavRow[] = [
  { href: '/r/popular', icon: 'popular', label: 'Popular' },
  { href: '/r/all', icon: 'all', label: 'All' },
]
