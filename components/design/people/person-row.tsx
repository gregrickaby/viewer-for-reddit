import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import { compactNumber } from '@/lib/format'

import styles from './person-row.module.css'

interface PersonRowProps {
  /** The person's name without the `u/` prefix. */
  name: string
  /** The person's page, usually `/user/<name>`. */
  href: string
  /** The person's picture, already passed through `safeMediaUrl()`. Without one, a person icon shows. */
  src?: string | null
  /** The person's total karma, or null when it isn't known. */
  karma?: number | null
  /** The Follow button, at the end of the row. */
  follow?: ReactNode
  /** Draws the row for the side panel: a different hover fill, and the name underlined on hover. */
  panel?: boolean
}

/**
 * A person in search results: their 32px picture, `u/name`, their karma and an optional Follow
 * slot. The name's link stretches over the row; the Follow slot stays on top and clickable. It
 * is a list item: put it in `SearchSection`, `SearchPanelGroup` or a `ul`.
 *
 * @summary a search result person: picture, name, karma and a Follow slot
 */
export function PersonRow({
  follow,
  href,
  karma = null,
  name,
  panel = false,
  src,
}: PersonRowProps) {
  return (
    <li className={styles.row} data-panel={panel || undefined}>
      <Avatar size={32} src={src} />
      <div className={styles.text}>
        <h3 className={styles.name}>
          <Link className={styles.link} href={href as Route}>
            u/{name}
          </Link>
        </h3>
        {karma !== null ? <p className={styles.meta}>{compactNumber(karma)} karma</p> : null}
      </div>
      {follow ? <div className={styles.follow}>{follow}</div> : null}
    </li>
  )
}
