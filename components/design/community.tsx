import type { Route } from 'next'
import Link from 'next/link'

import { Avatar } from '@/components/design/avatar'
import { Icon } from '@/components/design/icon'

import styles from './community.module.css'

interface CommunityProps {
  /** Where the link goes, usually `/r/<name>`. */
  href: string
  /** The community name without the `r/` prefix. */
  name: string
  /** The community's picture. Without one, Reddit's round "r/" icon shows. */
  src?: string | null
  /** The community's own color, such as `#ff4500`, for the "r/" icon. The text color when empty. */
  color?: string | null
  /** The picture's size: 24, or 16 in a compact row. */
  size?: 16 | 24
}

/**
 * A link to a community: its 24 pixel (16 in a compact row) round picture, then its name in plain text. The picture
 * is decoration, because the name beside it already says which community this is. A community
 * with no picture gets Reddit's "r/" icon, in the community's color when it has one.
 *
 * @summary a community's picture and name as a plain link
 */
export function Community({ color, href, name, size = 24, src }: CommunityProps) {
  return (
    <Link className={styles.community} href={href as Route}>
      {src ? (
        <Avatar size={size} src={src} />
      ) : (
        <span
          className={size === 16 ? `${styles.icon} ${styles.small}` : styles.icon}
          style={color ? { color } : undefined}
        >
          <Icon name="community-fill" size={size} />
        </span>
      )}
      <span>r/{name}</span>
    </Link>
  )
}
