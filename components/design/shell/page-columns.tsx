import type { ReactNode } from 'react'

import scroll from '@/components/design/ui/scroller.module.css'

import styles from './page-columns.module.css'

/**
 * A page with a sidebar, as reddit.com lays it out: the page's column, up to 732px, with a 316px
 * sidebar 24px to its right from 768px. Under that the sidebar is hidden. Without a sidebar it
 * adds nothing around the page.
 *
 * @summary a page column with an optional 316px sidebar
 */
export function PageColumns({
  children,
  sidebar,
  sidebarScrolls,
}: {
  /** The page. */
  children: ReactNode
  /** What sits beside the page. It brings its own landmark, such as an `aside`. */
  sidebar?: ReactNode
  /** The sidebar stays under the header and scrolls inside itself when it's taller than the window. */
  sidebarScrolls?: boolean
}) {
  if (!sidebar) return children
  return (
    <div className={styles.columns} data-page-columns="">
      <div className={styles.page}>{children}</div>
      <div
        className={
          sidebarScrolls ? `${styles.sidebar} ${styles.scrolls} ${scroll.scroller}` : styles.sidebar
        }
      >
        {sidebar}
      </div>
    </div>
  )
}
