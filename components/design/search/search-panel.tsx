import type { Route } from 'next'
import Link from 'next/link'
import { useId, type ReactNode } from 'react'

import styles from './search-panel.module.css'

interface SearchPanelProps {
  /** The panel's name for screen readers. */
  label?: string
  /** `SearchPanelGroup`s. */
  children: ReactNode
}

/**
 * The side panel beside search results: a rounded box that holds labelled groups of rows. It
 * fills the width it is given, and the page decides where it sits and when it is shown.
 *
 * @summary the side panel of a search page, holding groups of rows
 */
export function SearchPanel({ children, label = 'Related results' }: SearchPanelProps) {
  return (
    <aside aria-label={label} className={styles.panel}>
      {children}
    </aside>
  )
}

interface SearchPanelGroupProps {
  /** The group's heading, such as `Communities` or `People`. */
  title: string
  /** The group's name for screen readers, when the page has another section under the same heading. */
  label?: string
  /** Where the group's link goes, or nothing to leave the link out. */
  moreHref?: string
  /** The link's words, such as `See more communities`. */
  moreLabel?: string
  /** The rows: `CommunityRow` or `PersonRow` with `panel`, each its own list item. */
  children: ReactNode
}

/**
 * One group in the side panel: a small heading, its rows, and a link to the full list. A group
 * after the first has a hairline above it.
 *
 * @summary a labelled group of rows and a link in the search side panel
 */
export function SearchPanelGroup({
  children,
  label,
  moreHref,
  moreLabel = 'See more',
  title,
}: SearchPanelGroupProps) {
  const headingId = useId()
  return (
    <section
      aria-label={label}
      aria-labelledby={label ? undefined : headingId}
      className={styles.group}
    >
      <h2 className={styles.title} id={headingId}>
        {title}
      </h2>
      <ul className={styles.list}>{children}</ul>
      {moreHref ? (
        <Link className={styles.more} href={moreHref as Route}>
          {moreLabel}
        </Link>
      ) : null}
    </section>
  )
}
