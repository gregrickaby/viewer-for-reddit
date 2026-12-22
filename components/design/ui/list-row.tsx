import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import { Icon } from '@/components/design/ui/icon'

import styles from './list-row.module.css'

interface ListRowProps {
  /** The name as shown, such as `r/fernclub`, `u/fernfan` or a custom feed's name. */
  name: string
  /** Where the row's link goes. */
  href: string
  /** The picture, already passed through `safeMediaUrl()`. Without one, an icon shows. */
  src?: string | null
  /** Blurs the picture. */
  blurred?: boolean
  /** Marks a community's row: without a picture it shows the r/ icon, not the person icon. */
  community?: boolean
  /** A community's own title, under the name. It stops at two lines. */
  tagline?: string | null
  /** Plain text under the name, stopped at three lines. Without it the name is centered. */
  description?: string | null
  /** A short line between the name and the description, such as "12 communities · Private". */
  details?: string | null
  /** Buttons at the end of the row, outside the link and 8px apart, such as Joined. */
  actions?: ReactNode
}

/**
 * A row of the Subscriptions page and the list of custom feeds: a 40px round picture, a name
 * with an optional tagline, details line and description, and actions at the end. The picture and text
 * are one link; the actions sit beside it. There are no dividers and no hover fill: only the
 * name changes color. It is a list item: put it in `ListRows`.
 *
 * @summary a list row: picture, name, description and actions
 */
export function ListRow({
  actions,
  blurred = false,
  community = false,
  description,
  details,
  href,
  name,
  src,
  tagline,
}: ListRowProps) {
  return (
    <li className={styles.row}>
      <Link
        className={styles.link}
        data-centered={description || details || tagline ? undefined : ''}
        href={href as Route}
      >
        {community && !src ? (
          <span className={styles.icon}>
            <Icon name="community-fill" size={40} />
          </span>
        ) : (
          <Avatar blurred={blurred} size={40} src={src} />
        )}
        <span className={styles.text}>
          <span className={styles.name}>{name}</span>
          {tagline ? <span className={styles.tagline}>{tagline}</span> : null}
          {details ? <span className={styles.meta}>{details}</span> : null}
          {description ? <span className={styles.description}>{description}</span> : null}
        </span>
      </Link>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </li>
  )
}

/**
 * The list the rows go in: a real `ul` with no bullets, padding or gaps.
 *
 * @summary the list for list rows
 */
export function ListRows({ children }: { children: ReactNode }) {
  return (
    // Safari drops a list without bullets from the accessibility tree unless its role says it.
    <ul className={styles.list} role="list">
      {children}
    </ul>
  )
}
