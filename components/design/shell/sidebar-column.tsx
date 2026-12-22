'use client'

import { useState, type ReactNode } from 'react'

import styles from './sidebar.module.css'

/**
 * The sidebar's column, which remembers that a mouse opened the collapsed sidebar over the page.
 * The mouse opens it on the strip or the sidebar, not on the button, and once open it stays open
 * until the mouse leaves all three. Styles alone can't tell those two presses of the button apart.
 *
 * @summary the column that keeps the collapsed sidebar's flyout open
 */
export function SidebarColumn({ children }: { children: ReactNode }) {
  const [flyout, setFlyout] = useState(false)
  return (
    <div
      className={styles.column}
      data-flyout={flyout || undefined}
      // A press of the button folds or unfolds the column, so the flyout starts over.
      onClickCapture={(event) => {
        if (!(event.target as Element).closest('nav')) setFlyout(false)
      }}
      onPointerLeave={() => setFlyout(false)}
      // Movement only: a sidebar sliding out from under a resting mouse doesn't count.
      onPointerMove={(event) => {
        if (event.pointerType === 'touch') return
        if (document.documentElement.dataset.nav !== 'collapsed') return
        if ((event.target as Element).closest('nav, [data-hover-zone]')) setFlyout(true)
      }}
    >
      {children}
    </div>
  )
}
