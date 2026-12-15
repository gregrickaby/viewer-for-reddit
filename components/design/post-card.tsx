import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Action } from '@/components/design/action'
import { Community } from '@/components/design/community'
import { Icon } from '@/components/design/icon'

import styles from './post-card.module.css'

interface PostCardBaseProps {
  /**
   * The post's id, such as `abc123`. The title's id is built from it, so cards on separate
   * pages of a feed never share one.
   */
  postId: string
  /** The post's title, which is also the link to the post. */
  title: string
  /** Where the post opens, such as `/r/PlantClinic/comments/abc/title`. */
  href: string
  /** The community the post is in. */
  community: { href: string; name: string; src?: string | null; color?: string | null }
  /** How long ago the post was made, as it reads on screen, such as `3 hr. ago`. */
  time: string
  /** The exact time, as an ISO date, for the `<time>` element. */
  dateTime: string
  /** Shows the NSFW mark under the header. */
  nsfw?: boolean
  /** Shows the Spoiler tag in the NSFW mark's row, after it. It is the tag only: no cover. */
  spoiler?: boolean
  /** Shows the pinned (stickied) icon in the header's right group. */
  pinned?: boolean
  /** Shows the locked icon in the header's right group, after the pinned one. */
  locked?: boolean
  /** Shows the archived icon in the header's right group, after the locked one. */
  archived?: boolean
  /** Marks a post a moderator or an admin distinguished, as an icon and a label after the time. */
  distinguished?: 'moderator' | 'admin' | null
  /** The comment count as it reads on screen, such as `1.2K`. Four characters at most. */
  commentCount: string
  /** The comments link's accessible name. It starts with the visible count, such as `1.2K comments`. */
  commentLabel: string
  /** The vote pill. */
  vote: ReactNode
  /**
   * The Save action. Give it a visible label and an `aria-label`: on a narrow card the label
   * is hidden and the name stays.
   */
  save: ReactNode
  /** The Share action. */
  share: ReactNode
  /** The "..." button at the top right of the header. */
  more: ReactNode
  /** The Join button, for a community the reader hasn't joined. */
  join?: ReactNode
  /**
   * Hides an NSFW post's picture, video or thumbnail behind a cover. An image or video gets a
   * "View NSFW content" button that reveals it, and a link post's thumbnail stays covered. The
   * cover is the `blurred` copy the post type offers, with a plain dark box when there is none:
   * the sharp file is never a source of the cover. The real media sits in a closed `<details>`
   * after the button, which keeps lazy media from loading. Once open, the button stays
   * focusable as "Hide NSFW content", and shows only while it has keyboard focus.
   */
  gate?: boolean
  /**
   * The post's flair, as a pill right under the title. `parts` is the flair in order, with the
   * community's emoji as pictures. With a `backgroundColor` the pill is that color in both
   * themes and `textColor` picks black (`dark`) or white (`light`) text; without one the pill is
   * a neutral gray and the text follows the theme. A long flair is cut with an ellipsis by the
   * style, never in script.
   */
  flair?: {
    parts: ({ kind: 'text'; text: string } | { kind: 'emoji'; name: string; src: string })[]
    backgroundColor: string | null
    textColor: 'light' | 'dark'
  } | null
}

type PostCardContentProps =
  | {
      kind: 'text'
      /** The start of the post's text, as plain text. The card clamps it. */
      preview?: string
    }
  | {
      kind: 'image'
      /**
       * The picture. `width` and `height` set the box's shape. `blurred` is a small, already
       * blurred copy for the NSFW cover.
       */
      image: { src: string; alt: string; width: number; height: number; blurred?: string }
    }
  | {
      kind: 'video'
      /**
       * The video's shape, its player, and `blurred`, a small blurred copy of the poster for
       * the NSFW cover.
       *
       * The player is a slot because it is interactive: it fills the box and sits above the
       * card's link, so using it never opens the post. On a gated post it sits in a closed
       * `<details>`, which doesn't stop a poster, `preload="metadata"` or an eager frame from
       * loading. So the player must load nothing until it is seen or played: no `poster`,
       * `preload="none"`, `loading="lazy"` on any iframe or image.
       */
      video: {
        width: number
        height: number
        player: ReactNode
        blurred?: string
      }
    }
  | {
      kind: 'link'
      /** The address the post points to, written out in full with its scheme. */
      url: string
      /** A small picture of the page. Without one the title and address take the full width. */
      thumbnail?: string
      /** A small blurred copy of the thumbnail, for the NSFW cover. */
      thumbnailBlurred?: string
    }

type PostCardProps = PostCardBaseProps & PostCardContentProps

function Flair({ flair }: { flair: NonNullable<PostCardBaseProps['flair']> }) {
  const tone = flair.backgroundColor
    ? flair.textColor === 'dark'
      ? styles.flairDark
      : styles.flairLight
    : ''
  return (
    <p
      className={`${styles.flair} ${tone}`}
      style={flair.backgroundColor ? { backgroundColor: flair.backgroundColor } : undefined}
    >
      {flair.parts.map((part, index) =>
        part.kind === 'emoji' ? (
          <Image
            alt={`:${part.name}:`}
            className={styles.flairEmoji}
            height={16}
            key={index}
            src={part.src}
            unoptimized
            width={16}
          />
        ) : (
          part.text
        ),
      )}
    </p>
  )
}

const DISTINGUISHED = {
  admin: { icon: 'admin-filled', label: 'Post distinguished by admin', text: 'ADMIN' },
  moderator: { icon: 'mod-filled', label: 'Post distinguished by moderator', text: 'MOD' },
} as const

/** A 12px status icon with 4px beside it, named by text and not by color. */
function Status({
  icon,
  label,
  tone,
}: {
  icon: 'archive-filled' | 'lock-filled' | 'pin-filled'
  label: string
  tone: string
}) {
  return (
    <span aria-label={label} className={`${styles.status} ${tone}`} role="img">
      <Icon name={icon} size={12} />
    </span>
  )
}

function ExternalBadge() {
  return (
    <span aria-hidden="true" className={styles.badge}>
      <Icon name="external" size={12} />
    </span>
  )
}

/**
 * The cover: a small, already blurred copy, blurred 40px more. It reaches past its box, so the
 * blur's faded edge is clipped. Without a copy it is a plain dark box.
 */
function BlurredCover({ src }: { src?: string }) {
  return (
    <span aria-hidden="true" className={styles.coverFrame}>
      {src ? (
        <Image alt="" className={styles.cover} fill sizes="620px" src={src} unoptimized />
      ) : null}
    </span>
  )
}

/**
 * Shows its children, or when `enabled` a cover with a "View NSFW content" button. The children
 * wait in a closed `<details>` the button opens, as in the live app, so they aren't drawn until
 * then and nothing needs JavaScript. The cover is decoration: only the button has a name, so
 * nothing says what the picture shows. Open, the same `<summary>` stays in the tab order as
 * "Hide NSFW content", visible only while it has keyboard focus.
 */
function Gate({
  children,
  cover,
  enabled,
}: {
  children: ReactNode
  cover?: string
  enabled: boolean
}) {
  if (!enabled) return children
  return (
    <details className={styles.gate}>
      <summary className={styles.gateSummary}>
        <BlurredCover src={cover} />
        <span aria-hidden="true" className={styles.scrim} />
        <span className={styles.gateButton}>
          <span className={styles.showLabel}>View NSFW content</span>
          <span className={styles.hideLabel}>Hide NSFW content</span>
        </span>
      </summary>
      {children}
    </details>
  )
}

/**
 * A post in the feed. The whole card opens the post through the title's link, and every other
 * control sits above it. It has no state and no handlers, so it renders on the server: the
 * vote, save, share, more and join controls come in as slots, and an island can supply them.
 * It covers text, image, video and link posts.
 *
 * @summary a feed post with its header, title, text, picture or link, and action row
 */
export function PostCard(props: PostCardProps) {
  const {
    commentCount,
    commentLabel,
    community,
    dateTime,
    archived = false,
    distinguished = null,
    flair,
    href,
    gate = false,
    join,
    locked = false,
    more,
    nsfw = false,
    pinned = false,
    postId,
    save,
    share,
    spoiler = false,
    time,
    title,
    vote,
  } = props
  const crowded = Boolean(join) || pinned || locked || archived
  const titleId = `post-title-${postId}`
  const heading = (
    <h2 className={styles.title} id={titleId}>
      <Link className={styles.link} href={href as Route}>
        {title}
      </Link>
    </h2>
  )

  return (
    <article aria-labelledby={titleId} className={styles.card}>
      <header className={`${styles.header} ${crowded ? styles.crowded : ''}`}>
        <div className={styles.who}>
          <Community
            color={community.color}
            href={community.href}
            name={community.name}
            src={community.src}
          />
          <span aria-hidden="true" className={styles.dot}>
            •
          </span>
          <time className={styles.time} dateTime={dateTime}>
            {time}
          </time>
          {distinguished ? (
            <span
              aria-label={DISTINGUISHED[distinguished].label}
              className={`${styles.distinguished} ${
                distinguished === 'admin' ? styles.admin : styles.moderator
              }`}
              role="img"
            >
              <Icon name={DISTINGUISHED[distinguished].icon} size={12} />
              <span className={styles.distinguishedText}>{DISTINGUISHED[distinguished].text}</span>
            </span>
          ) : null}
        </div>
        <div className={styles.end}>
          {pinned || locked || archived ? (
            <div className={styles.statuses}>
              {pinned ? (
                <Status icon="pin-filled" label="Stickied post" tone={styles.moderator} />
              ) : null}
              {locked ? <Status icon="lock-filled" label="Locked post" tone={styles.gold} /> : null}
              {archived ? (
                <Status icon="archive-filled" label="Archived post" tone={styles.gold} />
              ) : null}
            </div>
          ) : null}
          {join ? <div className={styles.join}>{join}</div> : null}
          <div className={styles.more}>{more}</div>
        </div>
      </header>

      {nsfw || spoiler ? (
        <p className={styles.tags}>
          {nsfw ? (
            <span className={styles.nsfw}>
              <Icon name="nsfw" size={12} />
              NSFW
            </span>
          ) : null}
          {spoiler ? (
            <span className={styles.spoiler}>
              <Icon name="spoiler" size={12} />
              Spoiler
            </span>
          ) : null}
        </p>
      ) : null}

      {props.kind === 'link' ? (
        <div className={`${styles.linkRow} ${props.thumbnail ? styles.hasThumbnail : ''}`}>
          <div className={styles.linkText}>
            {heading}
            {flair ? <Flair flair={flair} /> : null}
            <p className={styles.url}>
              <a href={props.url} rel="noopener noreferrer" target="_blank">
                {props.url}
              </a>
            </p>
          </div>
          {props.thumbnail ? (
            <a
              aria-hidden="true"
              className={styles.thumbnail}
              href={props.url}
              rel="noopener noreferrer"
              tabIndex={-1}
              target="_blank"
            >
              {gate ? (
                <>
                  <BlurredCover src={props.thumbnailBlurred} />
                  <span aria-hidden="true" className={styles.scrim} />
                </>
              ) : (
                <Image alt="" fill sizes="130px" src={props.thumbnail} unoptimized />
              )}
              <ExternalBadge />
            </a>
          ) : null}
        </div>
      ) : (
        <>
          {heading}
          {flair ? <Flair flair={flair} /> : null}
        </>
      )}

      {props.kind === 'text' && props.preview ? (
        <p className={styles.preview}>{props.preview}</p>
      ) : null}

      {props.kind === 'image' ? (
        <div
          className={styles.media}
          style={{ aspectRatio: `${props.image.width} / ${props.image.height}` }}
        >
          <Gate cover={props.image.blurred} enabled={gate}>
            <div aria-hidden="true" className={styles.backdropFrame}>
              <Image
                alt=""
                aria-hidden="true"
                className={styles.backdrop}
                fill
                sizes="620px"
                src={props.image.src}
                unoptimized
              />
            </div>
            <Image
              alt={props.image.alt}
              className={styles.picture}
              fill
              sizes="620px"
              src={props.image.src}
              unoptimized
            />
          </Gate>
        </div>
      ) : null}

      {props.kind === 'video' ? (
        <div
          className={`${styles.media} ${styles.videoBox}`}
          style={{ aspectRatio: `${props.video.width} / ${props.video.height}` }}
        >
          <Gate cover={props.video.blurred} enabled={gate}>
            <div className={styles.player}>{props.video.player}</div>
          </Gate>
        </div>
      ) : null}

      <footer className={styles.actions}>
        {vote}
        <Action
          aria-label={commentLabel}
          href={href}
          icon="comment"
          label={commentCount}
          place="post"
        />
        <div className={styles.save}>{save}</div>
        {share}
      </footer>
    </article>
  )
}
