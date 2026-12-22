import type { Route } from 'next'
import Link from 'next/link'

import { TabsScroller } from './tabs-scroller'
import styles from './tabs.module.css'

/** One link in a row of page tabs. */
export interface Tab {
  /** Where the tab goes. */
  href: string
  /** The tab's visible text. */
  label: string
  /** How many items are behind the tab, already formatted by the caller, such as "1.2K". */
  count?: string
  /** Whether the tab is the page being shown. */
  current: boolean
}

/**
 * A row of links to switch between pages, marked with an underline or a filled pill on the current
 * tab. The row scrolls sideways when the tabs overflow, with an arrow on each side that has more.
 *
 * @summary a row of page tabs with an underline or pill look
 */
export function Tabs({
  label,
  tabs,
  look = 'underline',
}: {
  /** The accessible name of the navigation row. */
  label: string
  /** The tabs to show, in order. */
  tabs: Tab[]
  /** Draws the current tab with an underline or a filled pill. */
  look?: 'underline' | 'pill'
}) {
  if (tabs.length === 0) return null

  return (
    <TabsScroller look={look}>
      <nav aria-label={label} className={`${styles.tabs} ${styles[look]}`}>
        <span aria-hidden="true" className={styles.edge} data-edge="start" />
        {tabs.map((tab) => (
          <Link
            aria-current={tab.current ? 'page' : undefined}
            className={tab.current ? `${styles.tab} ${styles.current}` : styles.tab}
            href={tab.href as Route}
            key={`${tab.href}:${tab.label}`}
            prefetch={tab.current ? false : undefined}
          >
            {tab.label}
            {tab.count !== undefined ? <span className={styles.count}> {tab.count}</span> : null}
          </Link>
        ))}
        <span aria-hidden="true" className={styles.edge} data-edge="end" />
      </nav>
    </TabsScroller>
  )
}
