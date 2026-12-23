import type { ReactNode } from 'react'

import { PageColumns } from '@/components/design/shell/page-columns'

import styles from './home-columns.module.css'
import { RecentSidebar } from './recent-sidebar'

/**
 * Home with the recent posts beside it. The columns are always there, so the feed stays mounted
 * when the box comes or goes, and without a box the style sheet gives the feed the whole page.
 */
export function HomeColumns({ children }: { children: ReactNode }) {
  return (
    <PageColumns sidebar={<RecentSidebar />} sidebarScrolls>
      <div className={styles.home}>{children}</div>
    </PageColumns>
  )
}
