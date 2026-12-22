import type { Route } from 'next'
import Link from 'next/link'

import styles from './breadcrumb.module.css'

/**
 * The "← Home" line above a page that has a natural place to go back to. A post's page uses
 * `BackLink`, the round button, instead.
 *
 * @summary the "← Home" line above a page
 */
export function Breadcrumb({
  href,
  children,
}: {
  /** The page to go back to. */
  href: string
  /** The name of that page, such as `Home`. The arrow is added. */
  children: string
}) {
  return (
    <nav aria-label="Breadcrumb">
      <Link className={styles.link} href={href as Route} transitionTypes={['nav-back']}>
        {`← ${children}`}
      </Link>
    </nav>
  )
}
