import type { Route } from 'next'
import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import { Icon, type IconName } from '@/components/design/ui/icon'

import styles from './nav-list.module.css'

/** One link in the sidebar. */
export interface NavRow {
  /** Where the row goes. */
  href: string
  /** The row's visible text. */
  label: string
  /** An icon by name, or a picture. A community with neither shows `community-fill` in `color`. */
  icon?: IconName
  /** A picture drawn in place of the icon. */
  src?: string | null
  /** Blurs the picture. */
  blurred?: boolean
  /** The color of the fallback community icon. */
  color?: string | null
  /** Whether the row is the page being shown. */
  current?: boolean
  /** A plain link the browser follows by loading the page in full, not the client router. */
  plain?: boolean
  /** With `plain`: opens in a new tab. */
  newTab?: boolean
}

/** A titled group of sidebar rows that folds. */
export interface NavSection {
  /** The section's heading. */
  title: string
  /** The rows in the section. A section with no rows renders nothing. */
  rows: NavRow[]
  /** Whether the section starts open. */
  open?: boolean
  /** Shown above the heading, outside the fold, such as a filter box. */
  lead?: ReactNode
}

function RowMedia({ blurred, color, icon, src }: Omit<NavRow, 'href' | 'label'>) {
  if (src) {
    return (
      <span className={styles.picture}>
        <Avatar blurred={blurred} size={24} src={src} />
      </span>
    )
  }
  if (icon) {
    return (
      <span className={styles.icon}>
        <Icon name={icon} size={20} />
      </span>
    )
  }
  return (
    <span className={styles.icon} style={color ? { color } : undefined}>
      <Icon name="community-fill" size={24} />
    </span>
  )
}

function Row({ row }: { row: NavRow }) {
  const className = row.current ? `${styles.row} ${styles.current}` : styles.row
  const content = (
    <>
      <RowMedia blurred={row.blurred} color={row.color} icon={row.icon} src={row.src} />
      <span className={styles.label}>{row.label}</span>
    </>
  )
  return (
    <li className={styles.item}>
      {row.plain ? (
        <a
          aria-current={row.current ? 'page' : undefined}
          className={className}
          href={row.href}
          rel={row.newTab ? 'noopener noreferrer' : undefined}
          target={row.newTab ? '_blank' : undefined}
        >
          {content}
        </a>
      ) : (
        <Link
          aria-current={row.current ? 'page' : undefined}
          className={className}
          href={row.href as Route}
          prefetch={row.current ? false : undefined}
        >
          {content}
        </Link>
      )}
    </li>
  )
}

/**
 * The sidebar's links: top rows, then folding sections separated by a line. Sections are native
 * `details` elements, so they fold with no script. A section with no rows renders nothing, and
 * neither does its line. Pass `leadingDivider` when the rows above sit in another list, so the
 * first section still opens with a line.
 *
 * @summary the sidebar's rows and folding sections
 */
export function NavList({
  leadingDivider = false,
  rows,
  sections,
}: {
  /** Opens the first shown section with a line, for rows that sit in another `NavList`. */
  leadingDivider?: boolean
  rows: NavRow[]
  sections: NavSection[]
}) {
  const shown = sections.filter((section) => section.rows.length > 0)

  return (
    <>
      {rows.length > 0 ? (
        <ul className={styles.list}>
          {rows.map((row) => (
            <Row key={row.href} row={row} />
          ))}
        </ul>
      ) : null}
      {shown.map((section, index) => (
        <Fragment key={section.title}>
          {rows.length > 0 || index > 0 || leadingDivider ? (
            <hr className={styles.divider} />
          ) : null}
          {section.lead}
          <details className={styles.section} open={section.open}>
            <summary className={styles.summary}>
              <span className={styles.heading}>{section.title}</span>
              <span className={styles.chevron}>
                <Icon name="chevron-down" size={20} />
              </span>
            </summary>
            <ul className={styles.list}>
              {section.rows.map((row) => (
                <Row key={row.href} row={row} />
              ))}
            </ul>
          </details>
        </Fragment>
      ))}
    </>
  )
}
