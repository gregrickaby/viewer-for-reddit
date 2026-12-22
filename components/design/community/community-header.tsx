import Image from 'next/image'
import type { ReactNode } from 'react'

import { Icon, type IconName } from '@/components/design/ui/icon'
import { communityParts, isProfileCommunity, plural } from '@/lib/format'

import styles from './community-header.module.css'

interface CommunityHeaderProps {
  /** The community name without the `r/` prefix, or `u_<username>` for a profile's. */
  name: string
  /** The community's picture, already passed through `safeMediaUrl()`, or null for Reddit's round "r/" icon (a person icon for a profile). */
  icon: string | null
  /** The community's own color, such as `#ff4500`, for the "r/" icon. The text color when empty. */
  color?: string | null
  /** The banner picture, already passed through `safeMediaUrl()`, or null for a plain gray band. */
  banner: string | null
  /** How many people have joined, or null when it isn't known. */
  members: number | null
  /** Why the community can't be shown, such as Private. It takes the member count's place. */
  status?: { icon: IconName; label: string }
  /** Shows the NSFW label next to the member count. */
  nsfw?: boolean
  /** Blurs the banner and the picture. */
  blurred?: boolean
  /** The community's own title, as plain text under the name and buttons. */
  tagline?: string
  /** The community's description, such as `FormattedText`. Shown in full, under the name. */
  description?: ReactNode
  /** The buttons at the right of the name, such as Join. Under the name on a phone. */
  actions?: ReactNode
}

/**
 * The top of a community page: a 64px banner, the community's round icon over its bottom edge,
 * the one `h1` (`r/<name>`, or `u/<username>` for a profile), the member count and NSFW label under the name, the actions, the
 * tagline and the description. From 768px the icon is 88px, overlaps the banner by 36px, and the actions sit
 * at the right of the name. Below 768px the banner is flat and full width, the icon is 48px
 * with its ring in its own row, and the actions drop under the name. The banner is decoration
 * with no accessible name. The space below the header belongs to the page.
 *
 * @summary the banner, icon, name, member count, actions and description of a community page
 */
export function CommunityHeader({
  actions,
  banner,
  blurred = false,
  color,
  description,
  icon,
  members,
  name,
  nsfw = false,
  status,
  tagline,
}: CommunityHeaderProps) {
  const person = !icon && isProfileCommunity(name)
  return (
    <header className={styles.root}>
      <div
        className={styles.banner}
        // The plain gray band has nothing to hide.
        data-blurred={(banner && blurred) || undefined}
        style={banner ? { backgroundImage: `url(${JSON.stringify(banner)})` } : undefined}
      />
      <div className={styles.identity}>
        {/* Not `Avatar`: that stops at 48px and falls back to a person icon, and this ring needs 88px and the "r/" icon. */}
        <span
          className={person ? `${styles.icon} ${styles.person}` : styles.icon}
          data-blurred={blurred || undefined}
          style={color && !person ? { color } : undefined}
        >
          {icon ? (
            <Image
              alt=""
              className={styles.picture}
              height={88}
              src={icon}
              unoptimized
              width={88}
            />
          ) : (
            <Icon name={person ? 'you-filled' : 'community-fill'} size={88} />
          )}
        </span>
        <div className={styles.info}>
          <h1 className={styles.name}>{communityParts(name)}</h1>
          {members !== null || nsfw || status ? (
            <p className={styles.meta}>
              {status ? (
                <span className={styles.status}>
                  <Icon name={status.icon} size={12} />
                  {status.label}
                </span>
              ) : null}
              {members !== null ? <span>{plural(members, 'member')}</span> : null}
              {members !== null && nsfw ? <span className="visually-hidden">, </span> : null}
              {nsfw ? (
                <span className={styles.nsfw}>
                  <Icon name="nsfw" size={12} />
                  NSFW
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
      {tagline ? <p className={styles.tagline}>{tagline}</p> : null}
      {description ? <div className={styles.description}>{description}</div> : null}
    </header>
  )
}

/**
 * The header's placeholder, the same size as a header with a banner, icon, name, count, two
 * buttons and a one-line description: the banner, the icon, the name and count lines, two pills
 * and the description line, with one busy label for assistive technology. When the reader allows motion, one soft band sweeps across all the shapes
 * in step.
 *
 * @summary a loading placeholder for the community header
 */
export function CommunityHeaderSkeleton() {
  return (
    <div aria-busy="true" className={styles.root}>
      <span className="visually-hidden">Loading community…</span>
      <div aria-hidden="true">
        <div
          className={`skeleton-sweep ${styles.shape} ${styles.banner} ${styles.skeletonBanner}`}
        />
        <div className={styles.identity}>
          <span
            className={`skeleton-sweep ${styles.shape} ${styles.icon} ${styles.skeletonIcon}`}
          />
          <div className={styles.info}>
            <span className={`skeleton-sweep ${styles.shape} ${styles.skeletonName}`} />
            <span className={`skeleton-sweep ${styles.shape} ${styles.skeletonMeta}`} />
          </div>
          <div className={styles.actions}>
            <span className={`skeleton-sweep ${styles.shape} ${styles.skeletonPill}`} />
            <span className={`skeleton-sweep ${styles.shape} ${styles.skeletonPill}`} />
          </div>
        </div>
        <div className={styles.skeletonDescription}>
          <span className={`skeleton-sweep ${styles.shape} ${styles.skeletonLine}`} />
        </div>
      </div>
    </div>
  )
}
