'use client'

import { useEffect, useState } from 'react'

import { NavFilter } from '@/components/design/shell/nav-filter'
import { NavList, type NavRow, type NavSection } from '@/components/design/shell/nav-list'
import { ICON_NAMES, type IconName } from '@/components/design/ui/icon'
import { usePagePath } from '@/components/islands/hooks/use-page-path'
import { currentHref } from '@/lib/nav-current'
import { filterNeedle, filterRows, matchNotice } from '@/lib/nav-filter'

/** How long typing pauses before the result is read out. */
const ANNOUNCE_AFTER_MS = 500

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
 *
 * `filter` puts a type-to-filter box above one section of communities. It narrows the rows already
 * here; the row whose link is `keep` always stays.
 */
export function SidebarNav({
  filter,
  ignore = [],
  leadingDivider = false,
  path,
  rows,
  sections,
}: {
  filter?: { section: string; keep: string }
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

  const [query, setQuery] = useState('')
  const [announced, setAnnounced] = useState({ needle: '', text: '' })
  const needle = filterNeedle(query)
  const filtered = sections.find((section) => section.title === filter?.section)
  const communities = filtered?.rows.filter((row) => row.href !== filter?.keep) ?? []
  const matches = filterRows(communities, needle)
  const notice = needle ? matchNotice(matches.length) : ''

  useEffect(() => {
    const timer = setTimeout(() => setAnnounced({ needle, text: notice }), ANNOUNCE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [needle, notice])

  function narrow(section: NavSection): NavSection {
    if (section !== filtered || communities.length === 0) return section
    return {
      ...section,
      lead: (
        <NavFilter
          announcement={announced.needle === needle ? announced.text : ''}
          empty={
            needle && matches.length === 0 ? `No communities match "${query.trim()}".` : undefined
          }
          label="Filter sidebar communities"
          onValueChange={setQuery}
          placeholder="Filter communities"
          value={query}
        />
      ),
      rows: section.rows.filter((row) => row.href === filter?.keep || matches.includes(row)),
    }
  }

  return (
    <NavList
      leadingDivider={leadingDivider}
      rows={rows.map(mark)}
      sections={sections.map((section) => {
        const narrowed = narrow(section)
        return { ...narrowed, rows: narrowed.rows.map(mark) }
      })}
    />
  )
}
