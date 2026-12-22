import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import { Icon } from '@/components/design/ui/icon'
import { NsfwMark } from '@/components/design/ui/nsfw-mark'
import { plural } from '@/lib/format'

import styles from './community-row.module.css'

interface CommunityRowProps {
  /** The community name without the `r/` prefix. */
  name: string
  /** The community's page, usually `/r/<name>`. */
  href: string
  /** The community's picture, already passed through `safeMediaUrl()`. Without one, Reddit's round "r/" icon shows. */
  src?: string | null
  /** The community's own color for the "r/" icon. */
  color?: string | null
  /** The community's own title, as plain text under the name. It stops at two lines. */
  tagline?: string | null
  /** The one-line description as plain text, or nothing for a community without one. */
  description?: string | null
  /** How many people have joined, or null when it isn't known. */
  members?: number | null
  /** The Join button, at the end of the row. */
  join?: ReactNode
  /** Draws the row for the side panel: a different hover fill, and the name underlined on hover. */
  panel?: boolean
  /** Adds the NSFW mark after the name. */
  nsfw?: boolean
  /** Blurs the picture. */
  blurred?: boolean
  /** A person's profile among the communities: the name reads `u/name`. */
  person?: boolean
}

/**
 * A community in search results: its 32px picture, `r/name`, a tagline and a description when it has one, the
 * member count and the Join slot. The name's link stretches over the row; the Join slot stays on
 * top and clickable. It is a list item: put it in `SearchSection`, `SearchPanelGroup` or a `ul`.
 *
 * @summary a search result community: picture, name, description, members and a Join slot
 */
export function CommunityRow({
  blurred = false,
  nsfw = false,
  color,
  description,
  href,
  join,
  members = null,
  name,
  panel = false,
  person = false,
  src,
  tagline,
}: CommunityRowProps) {
  const heading = (
    <h3 className={styles.name}>
      <Link className={styles.link} href={href as Route}>
        {person ? 'u/' : 'r/'}
        {name}
      </Link>
    </h3>
  )
  return (
    <li className={styles.row} data-panel={panel || undefined}>
      {src || person ? (
        <Avatar blurred={blurred} size={32} src={src} />
      ) : (
        <span className={styles.icon} style={color ? { color } : undefined}>
          <Icon name="community-fill" size={32} />
        </span>
      )}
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
        {tagline ? <p className={styles.tagline}>{tagline}</p> : null}
        {description ? <p className={styles.description}>{description}</p> : null}
        {members !== null ? <p className={styles.meta}>{plural(members, 'member')}</p> : null}
      </div>
      {join ? <div className={styles.join}>{join}</div> : null}
    </li>
  )
}
