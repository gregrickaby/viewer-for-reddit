import type { ReactNode } from 'react'

import styles from './menu-stage.module.css'

/**
 * A row with the trigger at one end and room around it, so an open menu has somewhere to
 * go. `edge="bottom"` puts the trigger at the bottom right, so a menu has to flip.
 */
export function MenuStage({
  children,
  edge = 'end',
}: {
  children: ReactNode
  edge?: 'end' | 'bottom'
}) {
  const className = [styles.stage, edge === 'bottom' && styles.bottom].filter(Boolean).join(' ')
  return <div className={className}>{children}</div>
}
