import type { ReactNode } from 'react'

import styles from './public-header.module.css'

interface PublicHeaderProps {
  /** A link home whose text is the site's name, with the mark before it. */
  brand: ReactNode
  /** The page links. Mark the one for this page with `aria-current="page"`. */
  links: ReactNode
  /** Links a phone's bar has no room for. They show from 32rem. */
  wideLinks?: ReactNode
}

/**
 * The bar at the top of the pages anyone can read without signing in: the site's mark and name,
 * and the page links, with the current page in a pale orange pill. It scrolls with the page. Every
 * part is a slot, and it needs no script.
 *
 * @summary the signed-out pages' header with the name and page links
 */
export function PublicHeader({ brand, links, wideLinks }: PublicHeaderProps) {
  return (
    <header className={styles.header}>
      <div className={styles.brand}>{brand}</div>
      <nav aria-label="Site" className={styles.nav}>
        {links}
        {wideLinks ? <span className={styles.wide}>{wideLinks}</span> : null}
      </nav>
    </header>
  )
}
