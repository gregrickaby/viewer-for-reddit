import { NavList } from '@/components/design/shell/nav-list'

import { FEED_ROWS, MORE_ROWS } from './more-links'
import styles from './phone-links.module.css'

/**
 * The pages a phone can't reach through the sidebar, which it doesn't have: Popular, All and the
 * links the sidebar keeps at its foot. Home is a tab. It hides from 768px, where the sidebar shows
 * them. Plain rows, so it works without script.
 */
export function PhoneLinks() {
  return (
    <nav aria-label="More pages" className={styles.phone}>
      <NavList rows={[...FEED_ROWS, ...MORE_ROWS]} sections={[]} />
    </nav>
  )
}
