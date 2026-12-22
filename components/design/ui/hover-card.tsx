import type { ReactNode, Ref } from 'react'

import { Avatar } from '@/components/design/people/avatar'
import { Icon } from '@/components/design/ui/icon'
import { plural } from '@/lib/format'

import styles from './hover-card.module.css'

/**
 * The box of a hover card: a `hint` popover that opens 8px from the link that showed it, its
 * implicit anchor. The link points at `id` with `interestfor`. It has the tooltip role, since not
 * every screen reader gets one from the browser.
 *
 * @summary the popover a hover card opens in
 */
export function HoverCardBox({
  children,
  id,
  ref,
}: {
  /** The card's contents. */
  children: ReactNode
  /** The popover's id, which the link that opens it points at. */
  id: string
  /** The popover's element, for an owner that watches it open. */
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div className={styles.popover} id={id} popover="hint" ref={ref} role="tooltip">
      {children}
    </div>
  )
}

/** The NSFW icon and word, as a community's header draws them. */
function NsfwMark() {
  return (
    <span className={styles.nsfw}>
      <Icon name="nsfw" size={12} />
      NSFW
    </span>
  )
}

/** The 48px picture. A blur is clipped to the circle, so it doesn't spill over the text. */
function Picture({ blurred, src }: { blurred: boolean; src: string | null }) {
  if (!src || !blurred) return <Avatar size={48} src={src} />
  return (
    <span className={styles.blurred}>
      <Avatar size={48} src={src} />
    </span>
  )
}

/**
 * A community's hover card: picture, name and member count, then its title and up to four lines
 * of description. Without a picture it shows the round "r/" icon.
 *
 * @summary a community's preview card
 */
export function CommunityPreview({
  blurred = false,
  description,
  icon,
  members,
  name,
  nsfw = false,
  title,
}: {
  /** The community name without `r/`. */
  name: string
  /** Its picture, already passed through `safeMediaUrl()`, or null. */
  icon: string | null
  /** Blurs the picture, for an NSFW community under the reader's blur setting. */
  blurred?: boolean
  members: number | null
  nsfw?: boolean
  title?: string
  /** Plain text, so the card holds no links. */
  description?: string | null
}) {
  return (
    <div className={styles.card}>
      <div className={styles.identity}>
        {icon ? (
          <Picture blurred={blurred} src={icon} />
        ) : (
          <span className={styles.noPicture}>
            <Icon name="community-fill" size={48} />
          </span>
        )}
        <div className={styles.names}>
          <p className={styles.name}>{`r/${name}`}</p>
          {members !== null || nsfw ? (
            <p className={styles.meta}>
              {members !== null ? <span>{plural(members, 'member')}</span> : null}
              {nsfw ? <NsfwMark /> : null}
            </p>
          ) : null}
        </div>
      </div>
      {title || description ? (
        <div>
          {title ? <p className={styles.title}>{title}</p> : null}
          {description ? <p className={styles.description}>{description}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

/**
 * A person's hover card: picture, name, karma and when they joined.
 *
 * @summary a person's preview card
 */
export function PersonPreview({
  blurred = false,
  icon,
  joined,
  joinedOn,
  karma,
  name,
  nsfw = false,
}: {
  /** The username without `u/`. */
  name: string
  icon: string | null
  blurred?: boolean
  nsfw?: boolean
  /** Such as `34K karma`. */
  karma: string
  /** Such as `Joined 6 yr. ago`. */
  joined: string
  /** The full date, shown on hover. */
  joinedOn?: string
}) {
  return (
    <div className={styles.card}>
      <div className={styles.identity}>
        <Picture blurred={blurred} src={icon} />
        <div className={styles.names}>
          <p className={styles.name}>{`u/${name}`}</p>
          <p className={styles.meta}>
            <span>{karma}</span>
            <span title={joinedOn}>{joined}</span>
            {nsfw ? <NsfwMark /> : null}
          </p>
        </div>
      </div>
    </div>
  )
}

/** A suspended account: the person icon and name over what happened. */
export function SuspendedPreview({ name }: { name: string }) {
  return (
    <div className={styles.card}>
      <div className={styles.identity}>
        <Avatar size={48} />
        <div className={styles.names}>
          <p className={styles.name}>{`u/${name}`}</p>
          <p className={styles.note}>This account has been suspended by Reddit.</p>
        </div>
      </div>
    </div>
  )
}

/** A card that only says why there's no preview: private, banned, missing, or rate-limited. */
export function PreviewNotice({ message }: { message: string }) {
  return (
    <div className={styles.card}>
      <p className={styles.note}>{message}</p>
    </div>
  )
}

/** The card while it loads: a circle and two lines. */
export function PreviewSkeleton() {
  return (
    <div aria-busy="true" className={styles.card}>
      <span className="visually-hidden">Loading preview…</span>
      <div aria-hidden="true" className={styles.identity}>
        <span className={`skeleton-sweep ${styles.shape} ${styles.circle}`} />
        <div className={styles.names}>
          <span className={`skeleton-sweep ${styles.shape} ${styles.line}`} />
          <span className={`skeleton-sweep ${styles.shape} ${styles.line} ${styles.short}`} />
        </div>
      </div>
    </div>
  )
}
