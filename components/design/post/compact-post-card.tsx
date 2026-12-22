import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'

import { Community } from '@/components/design/community/community'
import { DistinguishedMark, Flair } from '@/components/design/people/author-marks'
import {
  BlurredCover,
  Byline,
  PostMedia,
  Status,
  coverLabel,
  type PostCardProps,
} from '@/components/design/post/post-card'
import { Icon } from '@/components/design/ui/icon'

import styles from './compact-post-card.module.css'

/** What the compact row adds to a post card's props. */
interface CompactExtras {
  /**
   * The small picture at the row's edge, which is not the full one: `src` is a file about as
   * wide as the box (104px, or 208px for dense screens). `blurred` is the already blurred copy
   * the cover shows. A link post falls back to its own `thumbnail`. Without a picture the box
   * holds a text-post icon, and is hidden under 768px.
   */
  thumb?: { src: string; blurred?: string } | null
  /**
   * A video's large picture, shown in the opened player before it plays. It is a CSS background
   * on the player's box, so the browser requests it only when the row opens (a `poster`
   * attribute is requested even in a box that is not shown). The caller passes a `safeMediaUrl`
   * result: the address is written into a style, so it must already be safe.
   */
  poster?: string
  /** A video's length as it reads on screen, such as `0:37`, in the thumbnail's badge. */
  duration?: string
  /** How many pictures a gallery has, in the thumbnail's badge. */
  galleryCount?: number
  /**
   * Opens the row's media when it first renders. The row is a `<details>`, so the button opens
   * and closes it without script.
   */
  expanded?: boolean
}

type CompactPostCardProps = PostCardProps & CompactExtras

function hostOf(url: string): string {
  return URL.parse(url)?.hostname.replace(/^www\./, '') || url
}

/** The small pill on the thumbnail's corner: the site of a link, the length of a video, the size of a gallery. */
function Badge({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className={styles.badge}>
      {children}
    </span>
  )
}

/**
 * A feed post as reddit.com's compact view draws it: a small picture at the edge (the left from
 * 768px, the right under it), the community line (or the author's, on a community's own page), the title and an action row of the vote, the
 * comments, Save and Share, with the "..." at the end. It takes the post card's props and slots,
 * so a feed can switch between the two. It has no state and no handlers.
 *
 * The button left of the vote is the summary of a `<details>` that opens the post's media under
 * the row, with no script: a picture, gallery, embed, GIF or video post. The media comes after the
 * action row in the markup, so focus reaches the vote, comments and Save before the player.
 * Nothing in it loads or plays before it opens. Link and text posts have nothing to open, and
 * the button is a dimmed icon that screen readers skip. The text of a post, its
 * crosspost box and its removal notice are not drawn: a removed post shows its title and row.
 *
 * @summary a compact feed post with a small picture, its title and an action row
 */
export function CompactPostCard(props: CompactPostCardProps) {
  const {
    archived = false,
    author,
    commentCount,
    commentLabel,
    community,
    dateTime,
    distinguished = null,
    duration,
    expanded = false,
    flair,
    galleryCount,
    gate = false,
    href,
    join,
    locked = false,
    more,
    nsfw = false,
    pinned = false,
    postId,
    poster,
    removal = null,
    save,
    share,
    spoiler = false,
    thumb,
    time,
    title,
    vote,
  } = props
  const titleId = `post-title-${postId}`
  const mediaId = `post-media-${postId}`
  const label = coverLabel(nsfw, spoiler)
  const link = props.kind === 'link' ? props : null
  const picture = removal ? null : (thumb?.src ?? link?.thumbnail ?? null)
  const blurred = thumb?.blurred ?? link?.thumbnailBlurred
  const covered = gate && picture !== null
  const hasMedia =
    !removal &&
    (props.kind === 'image' ||
      props.kind === 'gallery' ||
      props.kind === 'embed' ||
      props.kind === 'gif' ||
      props.kind === 'video')

  let badge: ReactNode = null
  if (!covered && !removal) {
    if (link) {
      badge = (
        <Badge>
          <Icon name="external" size={16} />
          <span>{hostOf(link.url)}</span>
        </Badge>
      )
    } else if (props.kind === 'video' && duration) {
      badge = (
        <Badge>
          <Icon name="play-filled" size={16} />
          <span>{duration}</span>
        </Badge>
      )
    } else if (props.kind === 'gallery' && galleryCount) {
      badge = (
        <Badge>
          <Icon name="gallery-filled" size={16} />
          <span>{galleryCount}</span>
        </Badge>
      )
    }
  }

  const thumbContent = covered ? (
    <>
      <BlurredCover src={blurred} />
      <span aria-hidden="true" className={styles.scrim} />
      <span aria-hidden="true" className={styles.warning}>
        <Icon name={spoiler ? 'spoiler' : 'nsfw'} size={24} />
      </span>
    </>
  ) : (
    <>
      {picture ? (
        <Image alt="" fill sizes="104px" src={picture} unoptimized />
      ) : (
        <span aria-hidden="true" className={styles.placeholderIcon}>
          <Icon name="text-post" size={20} />
        </span>
      )}
      {badge}
    </>
  )
  const placeholder = picture === null
  const thumbProps = {
    'data-placeholder': placeholder ? '' : undefined,
    'data-text': props.kind === 'text' || undefined,
    'data-thumbnail': '',
  }
  const box =
    link && picture ? (
      <a
        aria-hidden="true"
        className={styles.thumbnail}
        href={link.url}
        rel="noopener noreferrer"
        tabIndex={-1}
        target="_blank"
        {...thumbProps}
      >
        {thumbContent}
      </a>
    ) : (
      <div aria-hidden="true" className={styles.thumbnail} {...thumbProps}>
        {thumbContent}
      </div>
    )

  return (
    <article
      aria-labelledby={titleId}
      className={styles.card}
      data-holdable={more ? '' : undefined}
    >
      <header className={styles.header}>
        {author ? (
          <Byline author={author} size={16} />
        ) : (
          <Community
            blurred={community.blurred}
            color={community.color}
            href={community.href}
            interestFor={community.interestFor}
            name={community.name}
            size={16}
            src={community.src}
            transitionTypes={['nav-forward']}
          />
        )}
        <span aria-hidden="true" className={styles.dot}>
          •
        </span>
        <time className={styles.time} dateTime={dateTime}>
          {time}
        </time>
        {distinguished ? <DistinguishedMark distinguished={distinguished} noun="Post" /> : null}
        <span aria-hidden="true" className={styles.spacer} />
        {pinned || locked || archived ? (
          <span className={styles.statuses}>
            {pinned ? (
              <Status icon="pin-filled" label="Stickied post" tone={styles.moderator} />
            ) : null}
            {locked ? <Status icon="lock-filled" label="Locked post" tone={styles.gold} /> : null}
            {archived ? (
              <Status icon="archive-filled" label="Archived post" tone={styles.gold} />
            ) : null}
          </span>
        ) : null}
        {join ? <span className={styles.join}>{join}</span> : null}
      </header>

      <div className={styles.text}>
        <h2 className={styles.title} id={titleId}>
          <Link
            className={styles.link}
            data-card-link=""
            href={href as Route}
            transitionTypes={['nav-forward']}
          >
            {title}
          </Link>
        </h2>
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
        {flair ? <Flair flair={flair} /> : null}
      </div>

      {box}

      {hasMedia ? (
        <details className={styles.expando} open={expanded || undefined}>
          <summary
            aria-controls={mediaId}
            className={`${styles.expandButton} ${styles.expandSlot}`}
            data-expand=""
          >
            <span className="visually-hidden">
              <span className={styles.showLabel}>Expand post</span>
              <span className={styles.hideLabel}>Collapse post</span>
            </span>
            <span aria-hidden="true" className={styles.showLabel}>
              <Icon name="expand" size={16} />
            </span>
            <span aria-hidden="true" className={styles.hideLabel}>
              <Icon name="close" size={16} />
            </span>
          </summary>
        </details>
      ) : (
        <span
          aria-hidden="true"
          className={`${styles.expandButton} ${styles.expandSlot}`}
          data-disabled=""
          data-expand=""
        >
          <Icon name="expand" size={16} />
        </span>
      )}

      <footer className={styles.actions}>
        {vote}
        <Link
          aria-label={commentLabel}
          className={`${styles.plain} ${styles.comments}`}
          href={href as Route}
          transitionTypes={['nav-forward']}
        >
          <span className={styles.commentIcon}>
            <Icon name="comment" size={16} />
          </span>
          <span className={styles.commentShort}>{commentCount}</span>
          <span className={styles.commentFull}>{commentLabel}</span>
        </Link>
        <div className={`${styles.plain} ${styles.save}`}>{save}</div>
        <div className={`${styles.plain} ${styles.share}`}>{share}</div>
        <div className={styles.more}>{more}</div>
      </footer>

      {hasMedia ? (
        <div
          className={styles.panel}
          id={mediaId}
          style={
            poster ? ({ '--poster': `url(${JSON.stringify(poster)})` } as CSSProperties) : undefined
          }
        >
          <PostMedia {...props} gate={gate} href={href} label={label} />
        </div>
      ) : null}
    </article>
  )
}
