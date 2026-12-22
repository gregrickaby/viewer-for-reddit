import type { Route } from 'next'
import Link from 'next/link'
import { useId, type ReactNode } from 'react'

import { Icon } from '@/components/design/ui/icon'

import styles from './search-section.module.css'

interface SearchSectionProps {
  /** The section's heading, such as `Communities` or `Posts`. */
  title: string
  /** Where "See more" goes, usually the same search on that kind's own tab. Without it the link is left out. */
  moreHref?: string
  /** The rows: `CommunityRow`, `PersonRow` or `SearchPost`, each its own list item. */
  children: ReactNode
}

/**
 * A labelled group of search results: a heading with a "See more" link at its end, then the rows
 * as a list with a hairline under each. The section takes its name from the heading, so a
 * screen reader can jump to it.
 *
 * @summary a search results section: heading, "See more" link and rows with dividers
 */
export function SearchSection({ children, moreHref, title }: SearchSectionProps) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <header className={styles.header}>
        <h2 className={styles.title} id={headingId}>
          {title}
        </h2>
        {moreHref ? (
          <Link className={styles.more} href={moreHref as Route}>
            See more
            <Icon name="chevron-right" size={20} />
          </Link>
        ) : null}
      </header>
      <ul className={styles.list}>{children}</ul>
    </section>
  )
}
