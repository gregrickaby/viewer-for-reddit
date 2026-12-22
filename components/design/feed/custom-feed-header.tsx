import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'

import { Icon } from '@/components/design/ui/icon'
import { compactNumber } from '@/lib/format'

import styles from './custom-feed-header.module.css'

interface CustomFeedHeaderProps {
  /** The custom feed's name, shown as the page's `h1`. */
  name: string
  /** The feed's picture, already passed through `safeMediaUrl()`, or null for the communities icon. */
  icon: string | null
  /** Blurs the picture. */
  blurred?: boolean
  /** Who made the feed and where their profile is, or null when it isn't known. */
  owner: { name: string; href: string } | null
  /** How many communities the feed holds, or null when it isn't known. */
  communityCount: number | null
  /** The buttons at the end of the row, such as Edit. Leave empty on someone else's feed. */
  actions?: ReactNode
}

function countLabel(count: number) {
  return `${compactNumber(count)} ${count === 1 ? 'community' : 'communities'}`
}

/**
 * The top of a custom feed's page: a square picture with 12px corners (48px on a phone, 56px from
 * 768px, 88px from 960px), the feed's name as the one `h1`, a "Created by" line with the owner's
 * link and the community count under it, and the actions at the end of the row. Either detail
 * under the name can be missing. The line stays one line: a long owner name is cut with an
 * ellipsis, and the count is out of sight when it doesn't fit (screen readers still read it).
 * From 960px the picture, text and actions share a bottom edge.
 * The space below the header belongs to the page.
 *
 * @summary the picture, name, owner, community count and actions of a custom feed page
 */
export function CustomFeedHeader({
  actions,
  blurred = false,
  communityCount,
  icon,
  name,
  owner,
}: CustomFeedHeaderProps) {
  return (
    <header className={styles.root}>
      <span className={styles.icon} data-blurred={blurred || undefined}>
        {icon ? (
          <Image alt="" className={styles.picture} height={88} src={icon} unoptimized width={88} />
        ) : (
          <Icon name="communities-filled" size={40} />
        )}
      </span>
      <div className={styles.info}>
        <h1 className={styles.name}>{name}</h1>
        {owner || communityCount !== null ? (
          <p className={styles.meta}>
            {owner ? (
              <span className={styles.byline}>
                Created by{' '}
                <Link className={styles.owner} href={owner.href as Route}>
                  <span className={styles.ownerName}>u/{owner.name}</span>
                </Link>
              </span>
            ) : null}
            {owner && communityCount !== null ? <span className="visually-hidden">, </span> : null}
            {communityCount !== null ? (
              <span className={styles.count}>{countLabel(communityCount)}</span>
            ) : null}
          </p>
        ) : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  )
}

interface CommunitiesHeaderProps {
  /**
   * The communities being read together, each with the path of its page. `label` is how it
   * reads, `r/name` unless given (`u/name` for a person's profile subreddit).
   */
  communities: { name: string; href: string; label?: string }[]
}

/**
 * The heading of a page that reads several communities at once: the one `h1` holds each
 * community's name (`r/name`) as a link to it, joined with " + ". It has no picture, owner or
 * actions, and long lists wrap onto more lines. It uses the custom feed header's type.
 *
 * @summary the heading of a page that merges several communities
 */
export function CommunitiesHeader({ communities }: CommunitiesHeaderProps) {
  return (
    <header className={styles.merged}>
      <h1 className={styles.name}>
        {communities.map((community, index) => (
          <Fragment key={community.name}>
            {index > 0 ? ' + ' : null}
            <Link className={styles.community} href={community.href as Route}>
              {community.label ?? `r/${community.name}`}
            </Link>
          </Fragment>
        ))}
      </h1>
    </header>
  )
}

/**
 * The custom feed header's placeholder, the same height at each width: the picture box, a name
 * line and a "Created by" line, with one busy label for assistive technology. When the reader
 * allows motion, one soft band sweeps across the shapes in step.
 *
 * @summary a loading placeholder for the custom feed header
 */
export function CustomFeedHeaderSkeleton() {
  return (
    <div aria-busy="true" className={styles.root}>
      <span className="visually-hidden">Loading custom feed…</span>
      <span
        aria-hidden="true"
        className={`skeleton-sweep ${styles.shape} ${styles.icon} ${styles.skeletonIcon}`}
      />
      <div aria-hidden="true" className={styles.info}>
        <span className={`skeleton-sweep ${styles.shape} ${styles.skeletonName}`} />
        <span className={`skeleton-sweep ${styles.shape} ${styles.skeletonMeta}`} />
      </div>
    </div>
  )
}
