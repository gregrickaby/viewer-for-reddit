import type { ReactNode } from 'react'

import styles from './public-footer.module.css'

/**
 * The end of the pages anyone can read without signing in: the site's links, centered, over a
 * short note such as the disclaimer.
 *
 * @summary the signed-out pages' footer with links and a note
 */
export function PublicFooter({
  links,
  note,
}: {
  /** The footer's links. */
  links: ReactNode
  /** The line of small print. */
  note: ReactNode
}) {
  return (
    <footer className={styles.footer}>
      {links}
      <p className={styles.note}>{note}</p>
    </footer>
  )
}
