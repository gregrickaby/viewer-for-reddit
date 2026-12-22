import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import { NsfwMark } from '@/components/design/ui/nsfw-mark'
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
  /** Adds the NSFW mark after the name. */
  nsfw?: boolean
  /** Blurs the picture. */
  blurred?: boolean
}

/**
 * A person in search results: their 32px picture, `u/name`, their karma and an optional Follow
 * slot. The name's link stretches over the row; the Follow slot stays on top and clickable. It
 * is a list item: put it in `SearchSection`, `SearchPanelGroup` or a `ul`.
 *
 * @summary a search result person: picture, name, karma and a Follow slot
 */
export function PersonRow({
  blurred = false,
  nsfw = false,
  follow,
  href,
  karma = null,
  name,
  panel = false,
  src,
}: PersonRowProps) {
  const heading = (
    <h3 className={styles.name}>
      <Link className={styles.link} href={href as Route}>
        u/{name}
      </Link>
    </h3>
  )
  return (
    <li className={styles.row} data-panel={panel || undefined}>
      <Avatar blurred={blurred} size={32} src={src} />
      <div className={styles.text}>
        {nsfw ? (
          // Beside the heading, not in it: a long name is cut short, never the mark.
          <div className={styles.title}>
            {heading}
            <NsfwMark />
          </div>
        ) : (
          heading
        )}
        {karma !== null ? <p className={styles.meta}>{compactNumber(karma)} karma</p> : null}
      </div>
      {follow ? <div className={styles.follow}>{follow}</div> : null}
    </li>
  )
}
