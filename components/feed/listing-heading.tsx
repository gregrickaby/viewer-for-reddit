import { Breadcrumb } from '@/components/design/shell/breadcrumb'

import styles from './listing-heading.module.css'

/** The back link of a page drawn in this column, lined up with the title or avatar under it. */
export function ListingBackLink({ children, href }: { children: string; href: string }) {
  return (
    <div className={styles.heading}>
      <Breadcrumb href={href}>{children}</Breadcrumb>
    </div>
  )
}

/** A visible page heading, with who the page belongs to under it when someone else's, or a line saying what the page is. */
export function ListingTitle({
  title,
  owner,
  description,
  compact = false,
}: {
  title: string
  owner?: string
  description?: string
  /** The smaller size, for a community's or custom feed's name. A page's own title is large. */
  compact?: boolean
}) {
  return (
    <div className={styles.heading}>
      <h1 className={compact ? `${styles.title} ${styles.compact}` : styles.title}>{title}</h1>
      {owner ? <p className={styles.owner}>by u/{owner}</p> : null}
      {description ? <p className={styles.description}>{description}</p> : null}
    </div>
  )
}
