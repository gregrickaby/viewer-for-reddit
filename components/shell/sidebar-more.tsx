import Link from 'next/link'

import { Icon } from '@/components/design/ui/icon'

import { MORE_ROWS } from './more-links'
import styles from './sidebar-more.module.css'

/**
 * Links at the foot of the sidebar that have no row of their own. A plain list, since the sidebar
 * is already a navigation landmark. Static, so it renders in the prerendered shell.
 */
export function SidebarMore() {
  return (
    <ul className={styles.list}>
      {MORE_ROWS.map((row) => (
        <li key={row.href}>
          {row.plain ? (
            <a
              className={styles.link}
              href={row.href}
              rel={row.newTab ? 'noopener noreferrer' : undefined}
              target={row.newTab ? '_blank' : undefined}
            >
              {row.label}
              {row.newTab ? <Icon name="external" size={12} /> : null}
            </a>
          ) : (
            <Link className={styles.link} href={row.href as '/active'}>
              {row.label}
            </Link>
          )}
        </li>
      ))}
    </ul>
  )
}
