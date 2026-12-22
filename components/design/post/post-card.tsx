/* oxlint-disable nextjs/no-img-element -- the caller passes the renditions it wants as `srcSet` */
import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Community } from '@/components/design/community/community'
import { pictureAttributes } from '@/components/design/media/picture-link'
import { DistinguishedMark, Flair, type FlairProps } from '@/components/design/people/author-marks'
import { Avatar } from '@/components/design/people/avatar'
import { CARD_SIZES } from '@/components/design/post/picture-sizes'
import { Action } from '@/components/design/ui/action'
import { Icon } from '@/components/design/ui/icon'
import { Notice } from '@/components/design/ui/notice'
import { communityName, communityParts, isProfileCommunity } from '@/lib/format'

import styles from './post-card.module.css'

interface PostCardBaseProps {
  /**
   * The post's id, such as `abc123`. The title's id is built from it, so cards on separate
   * pages of a feed never share one.
   */
  postId: string
  /** The post's title, the link to the post in the `feed` layout. */
  title: string
  /** Where the post opens, such as `/r/PlantClinic/comments/abc/title`. */
  href: string
  /**
   * `feed` (the default) is the card in a list: the title links to the post and the whole card
   * opens it. `post` is the post on its own page: an `h1` title with no link, the author under
   * the community, the full text and no card-wide click.
   */
  layout?: 'feed' | 'post'
  /** How long ago the post was made, as it reads on screen, such as `3 hr. ago`. */
  time: string
  /** The exact time, as an ISO date, for the `<time>` element. */
  dateTime: string
  /** Shows the NSFW mark under the header. */
  nsfw?: boolean
  /**
   * Shows the Spoiler tag in the NSFW mark's row, after it. With `gate` it also names the cover:
   * "View spoiler" alone, or "View NSFW content & spoilers" together with `nsfw`.
   */
  spoiler?: boolean
  /** Shows the pinned (stickied) icon in the header's right group. */
  pinned?: boolean
  /** Shows the locked icon in the header's right group, after the pinned one. */
  locked?: boolean
  /** Shows the archived icon in the header's right group, after the locked one. */
  archived?: boolean
  /** Marks a post a moderator or an admin distinguished, as an icon and a label after the time. */
  distinguished?: 'moderator' | 'admin' | null
  /**
   * Replaces the post's content with a gray notice with a trash can, "Post removed" or "Post deleted", for every
   * kind of post. The text, picture, gallery, embed, GIF, video, link address and thumbnail are left out of the
   * markup, and no NSFW or spoiler cover is drawn. The header, tags, title, flair and action
   * row stay. A click on the notice opens the post.
   */
  removal?: 'removed' | 'deleted' | null
  /** The comment count as it reads on screen, such as `1.2K`. Up to four characters is the width the row is approved for; five or six, such as `12.3K` or `123.5K`, mark the row `data-long` and it makes room on narrow cards by closing gaps and dropping the Save and Share labels. */
  commentCount: string
  /** The comments link's accessible name. It starts with the visible count, such as `1.2K comments`. */
  commentLabel: string
  /**
   * The post's formatted text, in the `post` layout only: between the title (and flair) and the
   * action row, after any media. A text post with `gate` and `spoiler` keeps it behind the same
   * 88px cover as the preview. The page gives it as a slot, such as `FormattedText`.
   */
  body?: ReactNode
  /**
   * The Translate control of a post with no text, in the `post` layout only: below the content
   * and above the action row, outside any cover. A post with text puts it in `body`, under the
   * text. Left out with `removal`.
   */
  translate?: ReactNode
  /** The vote pill. */
  vote: ReactNode
  /**
   * The Save action. Give it a visible label and an `aria-label`: on a narrow card the label
   * is hidden and the name stays.
   */
  save: ReactNode
  /**
   * The Share action. Give it a visible label and an `aria-label`: on a card narrower than
   * 359px (363px with a count of five or six characters) the label is hidden and the name stays.
   */
  share: ReactNode
  /** The "..." button at the top right of the header, with the `Menu` it opens, such as a `PostMenu`. */
  more: ReactNode
  /**
   * The back button, in the `post` layout only: the first thing in the header, beside the
   * community's picture, and left of the post on windows 1472px and wider. Pass a `BackLink`.
   */
  back?: ReactNode
  /**
   * The Join button, for a community the reader hasn't joined. Under 768px it is plain blue text
   * after the time, separated by a dot, and from 768px the filled button at the right. It is
   * one element, so a screen reader reads it once. Pass a `Button` of size `xs`.
   */
  join?: ReactNode
  /**
   * Hides a post's picture, gallery, embed, GIF, video, thumbnail or text behind a cover. An image, gallery, embed, GIF or video gets a
   * button that reveals it, and a link post's thumbnail stays covered with no button. A text
   * post covers its preview with an 88px box when `spoiler` is set, and has no cover otherwise
   * or when it has no preview. The button reads "View NSFW content" for `nsfw`, "View spoiler"
   * for `spoiler`, and "View NSFW content & spoilers" for both, and one press clears both.
   *
   * It says only that a cover is on, so the caller picks it: the app covers a spoiler
   * always, and an NSFW post only when the reader blurs NSFW, so pass
   * `gate={spoiler || (nsfw && blurNsfw)}`. A post that is NSFW and a spoiler with NSFW blurring
   * off gets the combined label, because the card can't tell which part the reader may see. The
   * cover is the `blurred` copy the post type offers, with a plain dark box when there is none:
   * the sharp file is never a source of the cover. The real media sits in a closed `<details>`
   * after the button, which keeps lazy media from loading. Once open, the button stays
   * focusable as "Hide NSFW content" (or the matching label), and shows only while it has
   * keyboard focus.
   */
  gate?: boolean
  /**
   * The post's flair, as a pill right under the title. `parts` is the flair in order, with the
   * community's emoji as pictures. With a `backgroundColor` the pill is that color in both
   * themes and `textColor` picks black (`dark`) or white (`light`) text; without one the pill is
   * a neutral gray and the text follows the theme. A long flair is cut with an ellipsis by the
   * style, never in script.
   */
  flair?: FlairProps | null
  /**
   * Marks the post as a share of another post and draws its content in a bordered box that
   * shows the original: its community and time, its title, the content, and a footer with
   * its counts. `upvotes` and `comments` are whole phrases as they read on screen, such as
   * `101 upvotes` and `3 comments`. The original's community and title link to their own
   * pages, above the card's link to the shared post.
   *
   * When the shared post's title is the same as the original's (spaces trimmed), it isn't
   * drawn again: the card's link stays, with the title visually hidden, and the original's
   * title is the card's one heading, an `h2`. When the titles differ, the shared title keeps
   * its place above the box as the `h2` and the original's title is an `h3`. With `removal`
   * the notice replaces the whole box and nothing of the original is drawn.
   */
  crosspost?: {
    community: { href: string; name: string }
    time: string
    dateTime: string
    title: string
    href: string
    upvotes: string
    comments: string
  } | null
}

/** The community a post is shown under: its picture and name, linked. */
interface PostCardCommunity {
  href: string
  name: string
  src?: string | null
  /** Blurs the picture. */
  blurred?: boolean
  color?: string | null
  /** The id of a popover the link opens on hover or focus. */
  interestFor?: string
}

/** The post's author, shown in place of the community on the community's own page. */
interface PostCardAuthor {
  /** The profile, such as `/user/fernfan`. Null for a deleted account: the name is then plain text. */
  href: string | null
  /** The name without `u/`. */
  name: string
  /** The author's picture. Without one, the Avatar's person icon shows. */
  src?: string | null
  /** The id of a popover the link opens on hover or focus. */
  interestFor?: string
  /** The author's flair in the community, after the name. The `post` layout only. */
  flair?: FlairProps | null
}

/**
 * Who the header names: the post's community (Home and other mixed feeds), or its author (a
 * community's own page, where the community is already known). Exactly one.
 */
type PostCardWhoProps =
  | {
      /** The community the post is in. */
      community: PostCardCommunity
      author?: never
    }
  | {
      /** The `post` layout draws the author on its own line under the community. */
      community: PostCardCommunity
      author: PostCardAuthor
      layout: 'post'
    }
  | {
      community?: never
      /** The post's author: a 24px round picture and `u/name` in place of the community. */
      author: PostCardAuthor
    }

type PostCardContentProps =
  | {
      kind: 'text'
      /**
       * The start of the post's text, as plain text. The card clamps it. Behind a spoiler `gate`
       * it sits in a closed `<details>` under an 88px cover, so nothing reads it first.
       */
      preview?: string
    }
  | {
      kind: 'image'
      /**
       * The picture. `width` and `height` set the box's shape. `blurred` is a small, already
       * blurred copy for the NSFW cover.
       */
      image: {
        src: string
        alt: string
        width: number
        height: number
        blurred?: string
        /** The picture's smaller copies, as an `<img srcset>`. */
        srcSet?: string
        /** Loads at once and with high priority: the first picture on a page. Never set it on a covered post. */
        priority?: boolean
      }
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
      kind: 'gallery'
      /**
       * The gallery, as a `Gallery`, and `blurred`, a small blurred copy of the first picture for
       * the NSFW cover.
       *
       * The box is `min(540px, 100vw)` high, whatever the pictures' shapes, so it takes no size.
       * The card sets that height while the cover is closed; `Gallery` sets it once the cover is
       * open or there is none.
       * The gallery is a slot because it scrolls and has buttons: it sits above the card's link,
       * so its arrows, dots and captions never open the post. Give every item the card's own
       * `href`, also in a crosspost (the shared post, as for a picture), so a click on a picture
       * opens the post, over the page, with or without JavaScript. An empty gallery takes no
       * space and no clicks.
       *
       * On a gated post the view sits in a closed `<details>` and is not displayed until the
       * reveal, so find in page can't open it. Nothing in it may load before then: never pass
       * `priority` to the gallery of a gated post, which loads the first picture at once, and
       * let nothing else in the view request a file before it is shown.
       */
      gallery: { blurred?: string; view: ReactNode }
    }
  | {
      kind: 'embed'
      /**
       * The embed, as an `EmbedPreview`, its `aspectRatio` (width over height), and `blurred`, a
       * small blurred copy of the preview picture for the NSFW cover.
       *
       * The box is sized here, with the 220px and 540px limits the preview has, so the cover and
       * the preview are the same height; pass the same ratio to both. It draws its own radius and
       * border, so it replaces the picture box instead of sitting in it. The view is a slot
       * because it has a link of its own: it sits above the card's link, so a tap never opens
       * the post. With JavaScript the tap loads the player in place; without it the link opens
       * the original page. The player isn't requested before the tap; the preview's own picture is. An
       * audio player passes its fixed `height` in px, to both, and the box takes that in place of
       * the ratio.
       *
       * On a gated post the view sits in a closed `<details>` that is not displayed until the
       * reveal, so find in page can't open it, and the preview's picture isn't requested.
       */
      embed: { aspectRatio: number; blurred?: string; height?: number; view: ReactNode }
    }
  | {
      kind: 'gif'
      /**
       * The GIF, as a `GifMedia`, its `width` and `height` (the box's shape, as for a video) and
       * `blurred`, a small blurred copy of the still for the NSFW cover.
       *
       * The box has the 220px and 540px limits the GIF has, so the cover and the GIF are the
       * same height; pass the same size to both. A press on the picture opens the post, and only
       * the GIF label takes its own press. In a crosspost the picture opens the shared post.
       *
       * On a gated post the view sits in a closed `<details>` that is not displayed until the
       * reveal, so find in page can't open it. With JavaScript the clip gets no source until the
       * GIF is near the screen, and a closed view is never near it, and the still is a lazy
       * picture, so nothing is requested before the reveal. Without JavaScript the `<noscript>`
       * copy of the clip is part of the closed view and may still load.
       */
      gif: { blurred?: string; height: number; view: ReactNode; width: number }
    }
  | {
      kind: 'link'
      /** The address the post points to, written out in full with its scheme. */
      url: string
      /** A small picture of the page. Without one the title and address take the full width. */
      thumbnail?: string
      /** The thumbnail's smaller copies, as an `<img srcset>`. */
      thumbnailSrcSet?: string
      /** A small blurred copy of the thumbnail, for the NSFW cover. */
      thumbnailBlurred?: string
    }

export type PostCardProps = PostCardBaseProps & PostCardWhoProps & PostCardContentProps

/** A 12px status icon with 4px beside it, named by text and not by color. */
export function Status({
  icon,
  label,
  tone,
}: {
  icon: 'archive-filled' | 'lock-filled' | 'pin-filled'
  label: string
  tone: string | undefined
}) {
  return (
    <span
      aria-label={label}
      className={tone ? `${styles.status} ${tone}` : styles.status}
      role="img"
    >
      <Icon name={icon} size={12} />
    </span>
  )
}

/** The author's round picture (24px, 16px in a compact row) and `u/name`: a link to the profile, or plain text for a deleted account. `avatar={false}` leaves the picture out. */
export function Byline({
  author,
  avatar = true,
  size = 24,
}: {
  author: PostCardAuthor
  avatar?: boolean
  size?: 16 | 24
}) {
  const content = (
    <>
      {avatar ? <Avatar size={size} src={author.src} /> : null}
      <span className={styles.authorName}>u/{author.name}</span>
    </>
  )
  const className = size === 16 ? `${styles.author} ${styles.authorSmall}` : styles.author
  return author.href ? (
    <Link
      className={className}
      href={author.href as Route}
      interestfor={author.interestFor}
      transitionTypes={['nav-forward']}
    >
      {content}
    </Link>
  ) : (
    <span className={className}>{content}</span>
  )
}

/**
 * The header of the `post` layout: the community's 32px picture, then its name and the time over
 * the author and their flair. The picture's link repeats the name's, so it is hidden from
 * screen readers and the tab order.
 */
function PostNames({
  author,
  children,
  community,
}: {
  author?: PostCardAuthor
  /** What follows the community's name on its line: the time and any mark. */
  children: ReactNode
  community: PostCardCommunity
}) {
  return (
    <>
      <Link
        aria-hidden="true"
        className={styles.postIcon}
        data-post-icon=""
        href={community.href as Route}
        interestfor={community.interestFor}
        tabIndex={-1}
        transitionTypes={['nav-forward']}
      >
        {community.src || isProfileCommunity(community.name) ? (
          <Avatar blurred={community.blurred} size={32} src={community.src} />
        ) : (
          <span
            className={styles.postCommunityIcon}
            style={community.color ? { color: community.color } : undefined}
          >
            <Icon name="community-fill" size={32} />
          </span>
        )}
      </Link>
      <div className={styles.postNames} data-post-names="">
        <div className={styles.postLine}>
          <Link
            className={styles.postCommunity}
            href={community.href as Route}
            interestfor={community.interestFor}
            transitionTypes={['nav-forward']}
          >
            <span>{communityName(community.name)}</span>
          </Link>
          {children}
        </div>
        {author ? (
          <div className={styles.authorLine}>
            <Byline author={author} avatar={false} />
            {author.href && author.flair ? <Flair flair={author.flair} /> : null}
          </div>
        ) : null}
      </div>
    </>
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
export function BlurredCover({ src }: { src?: string }) {
  return (
    <span aria-hidden="true" className={styles.coverFrame}>
      {src ? (
        <Image alt="" className={styles.cover} fill sizes="620px" src={src} unoptimized />
      ) : null}
    </span>
  )
}

/** What the cover's button says, by what the post is marked as. */
export function coverLabel(nsfw: boolean, spoiler: boolean) {
  if (nsfw && spoiler) return 'NSFW content & spoilers'
  return spoiler ? 'spoiler' : 'NSFW content'
}

/**
 * Shows its children, or when `enabled` a cover with a "View ..." button. The children wait in
 * a closed `<details>` the button opens, so they aren't drawn until then
 * and nothing needs JavaScript. The cover is decoration: only the button has a name, so nothing
 * says what the picture shows. Open, the same `<summary>` stays in the tab order as
 * "Hide ...", visible only while it has keyboard focus. With `text` the box is a block 88px
 * high instead of filling a media box.
 */
function Gate({
  children,
  cover,
  enabled,
  label,
  text = false,
}: {
  children: ReactNode
  cover?: string
  enabled: boolean
  label: string
  text?: boolean
}) {
  if (!enabled) return children
  return (
    <details className={text ? `${styles.gate} ${styles.textGate}` : styles.gate}>
      <summary className={styles.gateSummary}>
        <BlurredCover src={cover} />
        <span aria-hidden="true" className={styles.scrim} />
        <span className={styles.gateButton}>
          <span className={styles.showLabel}>{`View ${label}`}</span>
          <span className={styles.hideLabel}>{`Hide ${label}`}</span>
        </span>
      </summary>
      {children}
    </details>
  )
}

/**
 * A photo's link, over the whole box. In a feed it opens the post, and the full-screen viewer
 * opens over the page instead. On the post's own page it goes to the full-size file.
 */
function PhotoLink({
  children,
  href,
  image,
  layout,
}: {
  children: ReactNode
  href: string
  image: { alt: string; height: number; src: string; width: number }
  layout: 'feed' | 'post'
}) {
  const attributes = pictureAttributes(image)
  return layout === 'post' ? (
    <a className={styles.pictureLink} href={image.src} {...attributes}>
      {children}
    </a>
  ) : (
    <Link
      className={styles.pictureLink}
      href={href as Route}
      transitionTypes={['nav-forward']}
      {...attributes}
    >
      {children}
    </Link>
  )
}

/**
 * A picture's file. A photo's `<img>` and its backdrop's must match, or two files load.
 * `sizes` and `srcSet` go before `src`, so no browser starts on `src` first.
 */
function pictureSource(
  image: { src: string; srcSet?: string },
  slot: keyof typeof CARD_SIZES,
  eager?: boolean,
) {
  return {
    loading: eager ? ('eager' as const) : ('lazy' as const),
    sizes: CARD_SIZES[slot],
    srcSet: image.srcSet || undefined,
    src: image.src,
  }
}

/**
 * The media box of an image, gallery, embed, GIF or video post, behind its NSFW or spoiler cover
 * when `gate` is set. Other kinds draw nothing. The card and the compact card share it. `href` is
 * the post a photo opens in a feed.
 */
export function PostMedia(
  props: {
    gate: boolean
    href: string
    label: string
    layout?: 'feed' | 'post'
  } & PostCardContentProps,
) {
  const { gate, href, label, layout = 'feed' } = props
  return (
    <>
      {props.kind === 'image' ? (
        <div
          className={styles.media}
          style={{ aspectRatio: `${props.image.width} / ${props.image.height}` }}
        >
          <Gate cover={props.image.blurred} enabled={gate} label={label}>
            <div aria-hidden="true" className={styles.backdropFrame}>
              <img
                {...pictureSource(props.image, layout)}
                alt=""
                aria-hidden="true"
                className={styles.backdrop}
                decoding="async"
              />
            </div>
            <PhotoLink href={href} image={props.image} layout={layout}>
              <img
                {...pictureSource(props.image, layout, props.image.priority)}
                alt={props.image.alt}
                className={styles.picture}
                decoding="async"
                fetchPriority={props.image.priority ? 'high' : undefined}
              />
            </PhotoLink>
          </Gate>
        </div>
      ) : null}

      {props.kind === 'gallery' ? (
        <div className={`${styles.slotBox} ${styles.galleryBox}`}>
          <Gate cover={props.gallery.blurred} enabled={gate} label={label}>
            <div className={`${styles.slotView} ${styles.interactive}`}>{props.gallery.view}</div>
          </Gate>
        </div>
      ) : null}

      {props.kind === 'embed' ? (
        <div
          className={`${styles.slotBox} ${props.embed.height === undefined ? styles.embedBox : styles.audioBox}`}
          style={
            props.embed.height === undefined
              ? { aspectRatio: String(props.embed.aspectRatio) }
              : { height: props.embed.height }
          }
        >
          <Gate cover={props.embed.blurred} enabled={gate} label={label}>
            <div className={`${styles.slotView} ${styles.interactive}`}>{props.embed.view}</div>
          </Gate>
        </div>
      ) : null}

      {props.kind === 'gif' ? (
        <div
          className={`${styles.slotBox} ${styles.gifBox}`}
          style={{ aspectRatio: `${props.gif.width} / ${props.gif.height}` }}
        >
          <Gate cover={props.gif.blurred} enabled={gate} label={label}>
            <div className={styles.slotView}>{props.gif.view}</div>
          </Gate>
        </div>
      ) : null}

      {props.kind === 'video' ? (
        <div
          className={`${styles.media} ${styles.videoBox}`}
          style={{ aspectRatio: `${props.video.width} / ${props.video.height}` }}
        >
          <Gate cover={props.video.blurred} enabled={gate} label={label}>
            <div className={styles.player}>{props.video.player}</div>
          </Gate>
        </div>
      ) : null}
    </>
  )
}

/**
 * A post in the feed, or on its own page with `layout="post"`. In the feed the whole card opens
 * the post through the title's link, and every other control sits above it. In the `post` layout
 * the title is the page's `h1` with no link, the header puts the author on its own line under the
 * community, the text isn't clamped, and nothing on the card opens the post. It has no state and
 * no handlers, so it renders on the server: the vote, save, share, more and join controls come in
 * as slots, and an island can supply them. It covers text, image, gallery, embed, GIF, video and
 * link posts.
 *
 * @summary a post card, in a feed or on its own page
 */
export function PostCard(props: PostCardProps) {
  const {
    commentCount,
    commentLabel,
    community,
    crosspost,
    dateTime,
    archived = false,
    author,
    back,
    body,
    distinguished = null,
    flair,
    href,
    gate = false,
    join,
    layout = 'feed',
    locked = false,
    more,
    nsfw = false,
    pinned = false,
    postId,
    removal = null,
    save,
    share,
    spoiler = false,
    time,
    title,
    translate,
    vote,
  } = props
  const postLayout = layout === 'post'
  const label = coverLabel(nsfw, spoiler)
  const crowded = Boolean(join) || pinned || locked || archived
  const titleId = `post-title-${postId}`
  const cross = crosspost && !removal ? crosspost : null
  const ownTitleDrawn = postLayout || !cross || cross.title.trim() !== title.trim()
  const heading = postLayout ? (
    <h1 className={styles.title} data-translate="" id={titleId}>
      {title}
    </h1>
  ) : ownTitleDrawn ? (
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
  ) : (
    <Link
      className={styles.link}
      data-card-link=""
      href={href as Route}
      id={titleId}
      transitionTypes={['nav-forward']}
    >
      <span className="visually-hidden">{title}</span>
    </Link>
  )
  const OriginalHeading = ownTitleDrawn && !postLayout ? 'h3' : 'h2'

  const link = props.kind === 'link' ? props : null
  const address = link ? (
    <p className={styles.url}>
      <a href={link.url} rel="noopener noreferrer" target="_blank">
        {link.url}
      </a>
    </p>
  ) : null
  const thumbnail = link?.thumbnail ? (
    <a
      aria-hidden="true"
      className={styles.thumbnail}
      href={link.url}
      rel="noopener noreferrer"
      tabIndex={-1}
      target="_blank"
    >
      {gate ? (
        <>
          <BlurredCover src={link.thumbnailBlurred} />
          <span aria-hidden="true" className={styles.scrim} />
        </>
      ) : (
        <img
          alt=""
          className={styles.thumbnailPicture}
          decoding="async"
          {...pictureSource({ src: link.thumbnail, srcSet: link.thumbnailSrcSet }, 'thumbnail')}
        />
      )}
      <ExternalBadge />
    </a>
  ) : null
  const posted = (
    <>
      <span aria-hidden="true" className={styles.dot}>
        •
      </span>
      <time className={styles.time} dateTime={dateTime}>
        {time}
      </time>
      {distinguished ? <DistinguishedMark distinguished={distinguished} noun="Post" /> : null}
    </>
  )
  const content = (
    <>
      {!removal && props.kind === 'text' && props.preview ? (
        <Gate enabled={gate && spoiler} label={label} text>
          <p className={styles.preview}>{props.preview}</p>
        </Gate>
      ) : null}

      {!removal ? (
        <PostMedia {...props} gate={gate} href={href} label={label} layout={layout} />
      ) : null}
    </>
  )

  return (
    <article
      aria-labelledby={titleId}
      className={styles.card}
      // A feed card with a "..." menu can be pressed and held to open it.
      data-holdable={!postLayout && more ? '' : undefined}
      data-layout={postLayout ? 'post' : undefined}
    >
      <header className={`${styles.header} ${crowded ? styles.crowded : ''}`}>
        <div className={styles.who}>
          {postLayout && back ? <div className={styles.postBack}>{back}</div> : null}
          {postLayout && community ? (
            <PostNames author={author} community={community}>
              {posted}
            </PostNames>
          ) : (
            <>
              {author ? (
                <Byline author={author} />
              ) : community ? (
                <Community
                  blurred={community.blurred}
                  color={community.color}
                  href={community.href}
                  interestFor={community.interestFor}
                  name={community.name}
                  src={community.src}
                  transitionTypes={['nav-forward']}
                />
              ) : null}
              {posted}
            </>
          )}
        </div>
        <div className={styles.end}>
          <span aria-hidden="true" className={styles.spacer} />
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
          {join ? (
            <div className={styles.join}>
              <span aria-hidden="true" className={styles.joinDot}>
                •
              </span>
              {join}
            </div>
          ) : null}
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

      {props.kind === 'link' && !removal && !cross ? (
        <div className={`${styles.linkRow} ${props.thumbnail ? styles.hasThumbnail : ''}`}>
          <div className={styles.linkText}>
            {heading}
            {flair ? <Flair flair={flair} /> : null}
            {address}
          </div>
          {thumbnail}
        </div>
      ) : (
        <>
          {heading}
          {flair ? <Flair alone={!ownTitleDrawn} flair={flair} /> : null}
          {removal ? (
            <Notice>
              <Icon name="trash" size={24} />
              {`Post ${removal}`}
            </Notice>
          ) : null}
        </>
      )}

      {cross ? (
        <div aria-label="Original post" className={styles.crosspost} role="group">
          <p className={styles.crossWho}>
            <Link
              className={styles.crossCommunity}
              href={cross.community.href as Route}
              transitionTypes={['nav-forward']}
            >
              <span className={styles.crossName}>{communityParts(cross.community.name)}</span>
            </Link>
            <span aria-hidden="true" className={styles.dot}>
              •
            </span>
            <time className={styles.time} dateTime={cross.dateTime}>
              {cross.time}
            </time>
          </p>
          <OriginalHeading className={styles.crossTitle}>
            <Link
              className={styles.crossLink}
              href={cross.href as Route}
              transitionTypes={['nav-forward']}
            >
              {cross.title}
            </Link>
          </OriginalHeading>
          {props.kind === 'link' ? (
            <div className={`${styles.linkRow} ${props.thumbnail ? styles.hasThumbnail : ''}`}>
              <div className={styles.linkText}>{address}</div>
              {thumbnail}
            </div>
          ) : null}
          {content}
          <p className={styles.crossStats}>
            <span>{cross.upvotes}</span>
            <span aria-hidden="true">·</span>
            <span>{cross.comments}</span>
          </p>
        </div>
      ) : (
        content
      )}

      {postLayout && body && !removal ? (
        <Gate enabled={gate && spoiler && props.kind === 'text'} label={label} text>
          <div className={styles.postBody}>{body}</div>
        </Gate>
      ) : null}

      {postLayout && !removal ? translate : null}

      <footer className={styles.actions} data-long={commentCount.length > 4 || undefined}>
        {vote}
        <Action
          aria-label={commentLabel}
          href={layout === 'post' ? '#comments' : href}
          icon="comment"
          label={commentCount}
          place="post"
          prefetch={layout === 'post' ? false : undefined}
          transitionTypes={['nav-forward']}
        />
        <div className={styles.save}>{save}</div>
        <div className={styles.share}>{share}</div>
      </footer>
    </article>
  )
}
