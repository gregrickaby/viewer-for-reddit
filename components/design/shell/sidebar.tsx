import type { ReactNode } from 'react'

import { Action } from '@/components/design/ui/action'

import styles from './sidebar.module.css'

/**
 * The sidebar navigation landmark. One popover element serves every width: hidden under 768px,
 * a panel opened by `SidebarButton` from 768px to 1199px, and always shown as a sticky column
 * from 1200px. It scrolls itself and resets the browser's popover box.
 *
 * @summary the sidebar navigation landmark
 */
export function Sidebar({
  children,
  id,
}: {
  /** The sidebar's id, which its button points at. */
  id: string
  /** The links and lists inside. */
  children: ReactNode
}) {
  return (
    <nav aria-label="Main" className={styles.sidebar} id={id} popover="auto">
      {children}
    </nav>
  )
}

/**
 * The site header's button that opens the sidebar panel between 768px and 1199px.
 *
 * @summary the button that opens the sidebar panel
 */
export function SidebarButton({ id }: { id: string }) {
  return <Action aria-label="Menu" icon="menu" place="header" popoverTarget={id} />
}
