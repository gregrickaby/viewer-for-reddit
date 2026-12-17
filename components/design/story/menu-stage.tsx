import type { ReactNode } from 'react'

import styles from './menu-stage.module.css'

/**
 * A row with the trigger at one end and room around it, so an open menu has somewhere to
 * go. `edge="start"` puts the trigger at the left, for a dropdown that opens from its start edge. `edge="bottom"` puts the trigger at the bottom right, so a menu has to flip.
 */
export function MenuStage({
  children,
  edge = 'end',
}: {
  children: ReactNode
  edge?: 'end' | 'start' | 'bottom'
}) {
  const className = [
    styles.stage,
    edge === 'bottom' && styles.bottom,
    edge === 'start' && styles.start,
  ]
    .filter(Boolean)
    .join(' ')
  return <div className={className}>{children}</div>
}
