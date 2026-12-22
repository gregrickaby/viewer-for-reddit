'use client'

import { NavList, type NavRow, type NavSection } from '@/components/design/shell/nav-list'
import { ICON_NAMES, type IconName } from '@/components/design/ui/icon'
import { usePagePath } from '@/components/islands/hooks/use-page-path'
import { currentHref } from '@/lib/nav-current'

/** The icon a row draws while it is the page being shown: its filled form, when it has one. */
function filled(icon: IconName | undefined): IconName | undefined {
  const name = `${icon}-filled`
  return icon && (ICON_NAMES as readonly string[]).includes(name) ? (name as IconName) : icon
}

/**
 * The sidebar's rows, with the one for the page being shown marked as current. The layout holds
 * the sidebar across client navigations, so the page's address is read here, in the browser, and
 * the rows follow it. Rendered on the server it reads the request's address, so the first HTML
 * already marks the row.
 *
 * `path` stands in for the address, for a page that isn't one of the rows' own. `ignore` lists
 * links that never count here, for rows another instance on the page already owns.
 */
export function SidebarNav({
  ignore = [],
  leadingDivider = false,
  path,
  rows,
  sections,
}: {
  ignore?: string[]
  leadingDivider?: boolean
  path?: string
  rows: NavRow[]
  sections: NavSection[]
}) {
  const pathname = usePagePath()
  const hrefs = [...rows, ...sections.flatMap((section) => section.rows)]
    .map((row) => row.href)
    .filter((href) => !ignore.includes(href))
  const here = currentHref(path ?? pathname, hrefs)

  function mark(row: NavRow): NavRow {
    if (row.href !== here) return { ...row, current: false }
    return { ...row, current: true, icon: filled(row.icon) }
  }

  return (
    <NavList
      leadingDivider={leadingDivider}
      rows={rows.map(mark)}
      sections={sections.map((section) => ({ ...section, rows: section.rows.map(mark) }))}
    />
  )
}
