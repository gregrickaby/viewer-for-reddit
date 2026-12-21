import { Breadcrumb } from '@/components/design/breadcrumb'

import styles from './listing-heading.module.css'

/**
 * The back link of a page drawn in this column, lined up with the page title. With `banner`, it
 * lines up with the banner under it, and takes the title's inset only on a narrow screen.
 */
export function ListingBackLink({
  banner = false,
  children,
  href,
}: {
  banner?: boolean
  children: string
  href: string
}) {
  return (
    <div className={banner ? styles.back : styles.heading}>
      <Breadcrumb href={href}>{children}</Breadcrumb>
    </div>
  )
}

/** A visible page heading, with who the page belongs to under it when someone else's, or a line saying what the page is. */
export function ListingTitle({
  title,
  owner,
  description,
  large = false,
}: {
  title: string
  owner?: string
  description?: string
  /** The 32px title of Subscriptions and Settings. */
  large?: boolean
}) {
  return (
    <div className={styles.heading}>
      <h1 className={large ? `${styles.title} ${styles.large}` : styles.title}>{title}</h1>
      {owner ? <p className={styles.owner}>by u/{owner}</p> : null}
      {description ? <p className={styles.description}>{description}</p> : null}
    </div>
  )
}
