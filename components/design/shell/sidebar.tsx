import type { ReactNode } from 'react'

import { Action } from '@/components/design/ui/action'
import scroll from '@/components/design/ui/scroller.module.css'
import { Tooltip } from '@/components/design/ui/tooltip'

import { SidebarColumn } from './sidebar-column'
import styles from './sidebar.module.css'

/**
 * The sidebar navigation landmark. One popover element serves every width: hidden under 768px,
 * a panel opened by `SidebarButton` from 768px to 1199px, and always shown as a sticky column
 * from 1200px. It resets the browser's popover box. A box inside it scrolls, so the line on its
 * edge stays put.
 *
 * From 1200px `<html data-nav="collapsed">` folds the column to a 32px strip. Its links can't be
 * reached then, until a mouse rests on the strip and the whole sidebar slides over the page.
 *
 * @summary the sidebar navigation landmark
 */
export function Sidebar({
  children,
  id,
  toggle,
}: {
  /** The sidebar's id, which its button points at. */
  id: string
  /** The links and lists inside. */
  children: ReactNode
  /** The button that collapses and expands the column, on its edge. It shows from 1200px. */
  toggle?: ReactNode
}) {
  return (
    <SidebarColumn>
      {toggle ? (
        <>
          <div className={styles.edge}>
            <div className={styles.toggle}>{toggle}</div>
          </div>
          <div aria-hidden="true" className={styles.hoverZone} data-hover-zone="" />
        </>
      ) : null}
      <nav aria-label="Main" className={styles.sidebar} id={id} popover="auto">
        <div className={`${styles.body} ${scroll.scroller}`}>{children}</div>
      </nav>
    </SidebarColumn>
  )
}

/**
 * The round button on the sidebar's edge that collapses and expands it, with a tooltip that says
 * which it will do.
 *
 * @summary the button that collapses and expands the sidebar
 */
export function SidebarToggleButton({
  controls,
  expanded,
  onToggle,
}: {
  /** The id of the sidebar it folds. */
  controls: string
  /** Whether the sidebar is shown in full. */
  expanded: boolean
  /** Called on a press. */
  onToggle: () => void
}) {
  const label = expanded ? 'Collapse navigation' : 'Expand navigation'
  return (
    <Tooltip text={label}>
      <Action
        aria-controls={controls}
        aria-expanded={expanded}
        aria-label={label}
        icon="menu"
        onClick={onToggle}
        place="edge"
      />
    </Tooltip>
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
