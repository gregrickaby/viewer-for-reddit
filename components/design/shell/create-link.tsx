import type { Route } from 'next'
import Link from 'next/link'

import styles from './create-link.module.css'

/** reddit.com's `add-square` glyph. */
const ADD_SQUARE =
  'M14.7 2H5.3C3.481 2 2 3.48 2 5.3v9.4C2 16.519 3.48 18 5.3 18h9.4c1.819 0 3.3-1.48 3.3-3.3V5.3C18 3.481 16.52 2 14.7 2Zm1.499 12.7a1.5 1.5 0 01-1.499 1.499H5.3A1.5 1.5 0 013.801 14.7V5.3A1.5 1.5 0 015.3 3.801h9.4A1.5 1.5 0 0116.199 5.3v9.4ZM14 10.9h-3.1V14H9.1v-3.1H6V9.1h3.1V6h1.8v3.1H14v1.8Z'

interface CreateLinkProps {
  /** The create-post page: `/submit`, or `/r/<name>/submit` inside a community. */
  href: string
}

/**
 * The header's way to a new post: a plus in a square, with "Create" beside it from 768px. It is a
 * plain link, so it works without script.
 *
 * @summary the header's Create link
 */
export function CreateLink({ href }: CreateLinkProps) {
  return (
    <Link aria-label="Create post" className={styles.create} href={href as Route}>
      <svg aria-hidden="true" height="20" viewBox="0 0 20 20" width="20">
        <path d={ADD_SQUARE} fill="currentColor" />
      </svg>
      <span className={styles.text}>Create</span>
    </Link>
  )
}
