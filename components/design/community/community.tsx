import type { Route } from 'next'
import Link from 'next/link'

import { Avatar } from '@/components/design/people/avatar'
import { Icon } from '@/components/design/ui/icon'
import { communityParts, isProfileCommunity } from '@/lib/format'

import styles from './community.module.css'

interface CommunityProps {
  /** Where the link goes, usually `/r/<name>`. */
  href: string
  /** The community name without the `r/` prefix. */
  name: string
  /** The community's picture. Without one, Reddit's round "r/" icon shows, or a person's for a profile. */
  src?: string | null
  /** Blurs the picture. */
  blurred?: boolean
  /** The community's own color, such as `#ff4500`, for the "r/" icon. The text color when empty. */
  color?: string | null
  /** The picture's size: 24, or 16 in a compact row. */
  size?: 16 | 24
  /** The id of a popover that opens when the link is hovered or focused, as `interestfor` does. */
  interestFor?: string
  /** The view transition types the link starts, such as `['nav-forward']` to slide into a page. */
  transitionTypes?: string[]
}

/**
 * A link to a community: its 24 pixel (16 in a compact row) round picture, then its name in plain text. The picture
 * is decoration, because the name beside it already says which community this is. A community
 * with no picture gets Reddit's "r/" icon, in the community's color when it has one. A profile's
 * (`u_<username>`) gets the person avatar instead.
 *
 * @summary a community's picture and name as a plain link
 */
export function Community({
  color,
  href,
  interestFor,
  name,
  size = 24,
  src,
  transitionTypes,
  blurred,
}: CommunityProps) {
  return (
    <Link
      className={styles.community}
      href={href as Route}
      interestfor={interestFor}
      transitionTypes={transitionTypes}
    >
      {src || isProfileCommunity(name) ? (
        <Avatar blurred={blurred} size={size} src={src} />
      ) : (
        <span
          className={size === 16 ? `${styles.icon} ${styles.small}` : styles.icon}
          style={color ? { color } : undefined}
        >
          <Icon name="community-fill" size={size} />
        </span>
      )}
      <span>{communityParts(name)}</span>
    </Link>
  )
}
