import type { ComponentProps, ReactNode } from 'react'

import type { CommunityHighlight } from '@/components/design/community/community-highlights'
import { Gallery, type GalleryItem as DesignGalleryItem } from '@/components/design/media/gallery'
import { GifMedia } from '@/components/design/media/gif-media'
import { CARD_SIZES } from '@/components/design/post/picture-sizes'
import type { PostCard } from '@/components/design/post/post-card'
import { VotePost } from '@/components/design/post/vote'
import { previewText } from '@/components/feed/preview-text'
import { FeedEmbed } from '@/components/islands/feed-embed'
import { HlsVideoPlayer } from '@/components/islands/hls-video-player'
import {
  communityPath,
  compactNumber,
  duration,
  hostOf,
  isoTime,
  plural,
  timeAgo,
} from '@/lib/format'
import { HOVER_CARD_ID } from '@/lib/hover-card'
import { flairHref } from '@/lib/url-state'
import type {
  AnimatedMedia,
  GalleryItem,
  ImageSet,
  PostMedia,
  PostView,
  VideoMedia,
} from '@/lib/view-models'

type DesignCardProps = ComponentProps<typeof PostCard>

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/** The props only some kinds of post take: `kind` and what it brings with it. */
type Content = DistributiveOmit<DesignCardProps, Exclude<keyof DesignCardProps, 'kind'>>

/** The widths, in file pixels, of a still that fills a card and of a cover's blurred copy. */
const STILL_WIDTH = 960
const COVER_WIDTH = 320

/** What the card shows when Reddit sends no size, or a size of zero: a 16 by 9 box. */
const FALLBACK_SIZE = { width: 16, height: 9 }

/** Controls the card takes as slots. A slot left out is left out of the card. */
export interface PostCardSlots {
  /** The vote pill. Without one, a disabled pill shows the score. */
  vote?: ReactNode
  save?: ReactNode
  share?: ReactNode
  more?: ReactNode
}

export interface MapPostCardOptions {
  /** The reader blurs NSFW posts (the `rv_blur_nsfw` setting). */
  blurNsfw: boolean
  /** Request time in milliseconds, for relative ages. */
  now: number
  slots?: PostCardSlots
  /**
   * Builds the media as if it were behind a cover: a video has no poster and preloads nothing, a
   * GIF has no source. For a row that keeps its media in a closed `<details>`.
   */
  lazyMedia?: boolean
  /**
   * Who the header names: the post's community (the default), or its author, on a community's
   * own page. An author has no picture, so no avatar is requested.
   */
  byline?: 'community' | 'author'
  /**
   * Loads the picture (a gallery's first one) at once and with high priority: the post at the top
   * of a page. A covered post ignores it.
   */
  priority?: boolean
  /**
   * `post` is the post on its own page: a gallery's pictures link to their full-size files, since
   * the post is already open. `feed` (the default) links them to the post.
   */
  layout?: 'feed' | 'post'
}

/** A shape for the card's box: the media's own size, or 16 by 9 when it has none. */
function sizeOf(width: number, height: number) {
  return width > 0 && height > 0 ? { width, height } : FALLBACK_SIZE
}

/** The player. Reddit's HLS stream carries the sound, so an island plays it; the MP4 has none. */
function Player({ gate, media, title }: { gate: boolean; media: VideoMedia; title: string }) {
  const { hls, mp4Fallback } = media.video
  return (
    <HlsVideoPlayer
      gate={gate}
      hasAudio={media.video.hasAudio}
      hls={hls}
      key={hls}
      label={title}
      mp4Fallback={mp4Fallback}
      poster={gate ? undefined : stillSrc(media.poster)}
      preload={gate ? 'none' : 'metadata'}
    />
  )
}

/** A GIF, as its looping clip, else as its animated picture. Null when it has neither. */
function gifOf(media: AnimatedMedia, alt: string, covered: boolean) {
  const source = media.loop ?? media.gif
  if (!source) return null
  const { width, height } = sizeOf(source.width, source.height)
  const view = media.loop ? (
    <GifMedia
      alt={alt}
      clip={media.loop.mp4}
      covered={covered}
      height={height}
      poster={stillSrc(media.poster)}
      width={width}
    />
  ) : (
    <GifMedia
      alt={alt}
      covered={covered}
      height={height}
      image={media.gif!.src}
      poster={stillSrc(media.poster)}
      width={width}
    />
  )
  return { blurred: blurredOf(media.poster ?? media.gif), height, view, width }
}

/** The cover is blurred a further 40px, so a small copy looks the same as the largest. */
function blurredOf(image: ImageSet | null | undefined): string | undefined {
  const blurred = image?.blurred
  return blurred ? renditionSrc(blurred, COVER_WIDTH) : undefined
}

/** One file for a slot that takes no `srcSet`, such as a video's poster. */
function stillSrc(image: ImageSet | null | undefined): string | undefined {
  return image ? renditionSrc(image, STILL_WIDTH) : undefined
}

/** The smallest rendition at least `minWidth` wide, else the source. */
function renditionSrc(image: { src: string; srcSet: string }, minWidth: number): string {
  const sizes = image.srcSet
    .split(',')
    .map((entry) => entry.trim().split(/\s+/))
    .flatMap(([url, width]) => {
      const px = Number.parseInt(width ?? '', 10)
      return url && Number.isFinite(px) ? [{ px, url }] : []
    })
    .sort((a, b) => a.px - b.px)
  // The source is the largest file there is, so it stands in when none is wide enough.
  return sizes.find((size) => size.px >= minWidth)?.url ?? image.src
}

/**
 * One slide of a gallery. In a feed every picture opens the post, as the card's own link does;
 * on the post's page it goes to its full-size file.
 */
function slideOf(
  item: GalleryItem,
  index: number,
  count: number,
  post: Pick<PostView, 'id' | 'permalink' | 'title'>,
  gate: boolean,
  layout: 'feed' | 'post',
): DesignGalleryItem {
  const key = `${post.id}-${index}`
  const link = item.outboundUrl
    ? { href: item.outboundUrl, label: hostOf(item.outboundUrl) }
    : undefined
  const caption = item.caption ?? undefined
  const { media } = item
  if (media.type === 'image') {
    const { width, height } = sizeOf(media.image.width, media.image.height)
    return {
      caption,
      href: layout === 'post' ? media.image.src : post.permalink,
      image: {
        alt: item.caption ?? `${post.title}, image ${index + 1} of ${count}`,
        height,
        src: media.image.src,
        srcSet: (layout === 'post' ? media.image.fullSrcSet : media.image.cardSrcSet) || undefined,
        width,
      },
      key,
      link,
    }
  }
  const view =
    media.type === 'video' ? (
      <Player gate={gate} media={media} title={post.title} />
    ) : (
      (gifOf(media, post.title, gate)?.view ?? null)
    )
  return { caption, key, link, media: view }
}

function firstImageOf(media: GalleryItem['media']): ImageSet | null {
  if (media.type === 'image') return media.image
  return media.poster ?? (media.type === 'animated' ? media.gif : null)
}

/**
 * The card's content: its `kind` and the props that kind takes. Media with nothing to show
 * (an animated post with no file, a removed post) falls back to a text post with no preview.
 */
function contentOf(
  post: PostView,
  gate: boolean,
  priority: boolean,
  layout: 'feed' | 'post',
): Content {
  const media: PostMedia = post.media
  // A covered picture is never fetched early: its file would arrive before the reader asks for it.
  const eager = priority && !gate
  const text = { kind: 'text', preview: previewText(post.body) } as const

  switch (media.type) {
    case 'image': {
      const { width, height } = sizeOf(media.image.width, media.image.height)
      return {
        kind: 'image',
        image: {
          alt: post.title,
          blurred: blurredOf(media.image),
          height,
          priority: eager,
          src: media.image.src,
          srcSet:
            (layout === 'post' ? media.image.fullSrcSet : media.image.cardSrcSet) || undefined,
          width,
        },
      }
    }
    case 'video': {
      const { width, height } = sizeOf(media.video.width, media.video.height)
      return {
        kind: 'video',
        video: {
          blurred: blurredOf(media.poster),
          height,
          player: <Player gate={gate} media={media} title={post.title} />,
          width,
        },
      }
    }
    case 'animated': {
      const gif = gifOf(media, post.title, gate)
      return gif ? { kind: 'gif', gif } : text
    }
    case 'gallery': {
      const first = media.items[0]
      return {
        kind: 'gallery',
        gallery: {
          blurred: first ? blurredOf(firstImageOf(first.media)) : undefined,
          view: (
            <Gallery
              items={media.items.map((item, index) =>
                slideOf(item, index, media.items.length, post, gate, layout),
              )}
              label={post.title}
              priority={eager}
              sizes={CARD_SIZES[layout]}
            />
          ),
        },
      }
    }
    case 'embed': {
      const { embed } = media
      const aspectRatio = embed.aspectRatio > 0 ? embed.aspectRatio : 16 / 9
      // An audio player has a fixed height in place of a shape.
      const height = embed.height ?? undefined
      return {
        kind: 'embed',
        embed: {
          aspectRatio,
          blurred: blurredOf(media.poster),
          height,
          view: (
            <FeedEmbed
              aspectRatio={aspectRatio}
              badge={embed.provider === 'youtube' ? 'youtube' : 'play'}
              cover={stillSrc(media.poster) ?? null}
              height={height}
              href={embed.originalUrl}
              label={post.title}
              player={{
                allow: embed.allow,
                sandbox: embed.sandbox,
                src: embed.iframeSrc,
                title: embed.title,
              }}
            />
          ),
        },
      }
    }
    case 'link':
      return {
        kind: 'link',
        thumbnail: media.thumbnail?.src,
        thumbnailSrcSet: media.thumbnail?.srcSet,
        thumbnailBlurred: blurredOf(media.thumbnail),
        url: media.url,
      }
    case 'none':
      return text
  }
}

function crosspostOf(post: PostView, now: number): DesignCardProps['crosspost'] {
  const from = post.crosspostFrom
  if (!from) return null
  return {
    comments: plural(from.numComments, 'comment'),
    community: { href: communityPath(from.subreddit), name: from.subreddit },
    dateTime: isoTime(from.createdUtc),
    href: from.permalink,
    time: timeAgo(from.createdUtc, now),
    title: from.title,
    upvotes: from.hideScore ? 'Score hidden' : plural(from.score, 'upvote'),
  }
}

/** The header's subject: the community, or the author with a hover card and no link when deleted. */
function whoOf(post: PostView, byline: 'community' | 'author', blurNsfw: boolean) {
  if (byline === 'author') {
    return {
      author: {
        href: post.author ? `/user/${post.author}` : null,
        interestFor: HOVER_CARD_ID,
        name: post.author ?? '[deleted]',
      },
    }
  }
  return {
    community: {
      color: post.communityColor,
      href: communityPath(post.subreddit),
      interestFor: HOVER_CARD_ID,
      name: post.subreddit,
      src: post.communityIcon,
      blurred: blurNsfw && post.communityNsfw,
    },
  }
}

/**
 * The design card's props for a post: the title opens the post, a spoiler (or NSFW with
 * blurring on) is covered, and a hidden score reads as a dot.
 */
export function mapPostCard(
  post: PostView,
  {
    blurNsfw,
    byline = 'community',
    layout = 'feed',
    lazyMedia = false,
    now,
    priority = false,
    slots = {},
  }: MapPostCardOptions,
) {
  const { flags } = post
  const gate = flags.spoiler || (flags.nsfw && blurNsfw)
  const vote = post.likes === 1 ? 'up' : post.likes === -1 ? 'down' : 'none'

  return {
    ...contentOf(post, gate || lazyMedia, priority, layout),
    archived: flags.archived,
    commentCount: compactNumber(post.numComments),
    commentLabel: plural(post.numComments, 'comment'),
    ...whoOf(post, byline, blurNsfw),
    crosspost: crosspostOf(post, now),
    dateTime: isoTime(post.createdUtc),
    distinguished: post.distinguished,
    flair: post.flair
      ? {
          backgroundColor: post.flair.backgroundColor,
          // A profile's posts are in no community with flair to filter by.
          href:
            post.flair.filter && !post.subreddit.startsWith('u_')
              ? (flairHref(post.subreddit, post.flair.filter) ?? undefined)
              : undefined,
          parts: post.flair.parts,
          textColor: post.flair.textColor,
        }
      : null,
    gate,
    href: post.permalink,
    locked: flags.locked,
    more: slots.more ?? null,
    nsfw: flags.nsfw,
    pinned: flags.stickied,
    postId: post.id,
    removal: post.removal,
    save: slots.save ?? null,
    share: slots.share ?? null,
    spoiler: flags.spoiler,
    time: timeAgo(post.createdUtc, now),
    title: post.title,
    vote: slots.vote ?? (
      <VotePost
        count={post.hideScore ? '•' : compactNumber(post.score)}
        disabled
        score={post.hideScore ? 'hidden' : post.score}
        vote={vote}
      />
    ),
  } satisfies DesignCardProps
}

/** The width of the compact row's picture on a dense screen: the smallest file that fills it. */
const THUMB_WIDTH = 208

function thumbOf(image: ImageSet | null | undefined) {
  return image ? { blurred: blurredOf(image), src: renditionSrc(image, THUMB_WIDTH) } : null
}

/**
 * The compact card's props for a post: everything `mapPostCard` gives, plus the small picture
 * for the row's edge, a video's length and a gallery's size.
 */
export function mapCompactCard(post: PostView, options: MapPostCardOptions) {
  const { media } = post
  const durationSec = media.type === 'video' ? media.video.durationSec : null
  const card = mapPostCard(post, { ...options, lazyMedia: true })
  return {
    ...card,
    duration:
      durationSec !== null && Number.isFinite(durationSec) && durationSec > 0
        ? duration(durationSec)
        : undefined,
    galleryCount: media.type === 'gallery' ? media.items.length : undefined,
    poster: media.type === 'video' && !card.gate ? stillSrc(media.poster) : undefined,
    thumb: post.removal === null ? thumbOf(stillOf(media)) : null,
  }
}

/** A post's small picture outside a card, a link's own thumbnail included, or null for none. */
export function thumbnailOf(post: PostView) {
  const { media } = post
  return thumbOf(media.type === 'link' ? media.thumbnail : stillOf(media))
}

/** The picture a row's thumbnail comes from: a still, never an animated file, which would load whole. */
function stillOf(media: PostMedia): ImageSet | null {
  switch (media.type) {
    case 'image':
      return media.image
    case 'video':
    case 'embed':
    case 'animated':
      return media.poster
    case 'gallery': {
      const first = media.items[0]?.media
      return first ? stillOf(first) : null
    }
    default:
      return null
  }
}

/** A pinned post as the community highlights show it: its small picture and counts, and its author as text with no picture. */
export function mapHighlight(post: PostView): CommunityHighlight {
  return {
    author: { name: post.author ?? '[deleted]' },
    comments: post.numComments,
    href: post.permalink,
    id: post.id,
    nsfw: post.flags.nsfw,
    spoiler: post.flags.spoiler,
    thumbnail: post.removal === null ? (thumbOf(stillOf(post.media))?.src ?? null) : null,
    title: post.title,
    votes: post.hideScore ? undefined : post.score,
  }
}
