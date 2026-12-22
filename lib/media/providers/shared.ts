import 'server-only'

import { previewImageSet } from '@/lib/media/images'
import { safeLinkUrl } from '@/lib/media/url'
import type { RedditLink } from '@/lib/reddit/schemas/link'
import type { EmbedView, ImageSet, PostMedia } from '@/lib/view-models'

/** Every embed iframe gets this sandbox. */
const EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-presentation allow-popups'

/** The default `allow` list for video players. */
export const VIDEO_ALLOW = 'autoplay; encrypted-media; picture-in-picture; fullscreen'

/** The best poster Reddit gives us: its preview of the post. */
export function posterOf(link: RedditLink): ImageSet | null {
  return previewImageSet(link.preview?.images[0])
}

/** The media's shape from Reddit's preview or oEmbed data, or `fallback`. */
export function aspectOf(link: RedditLink, fallback = 16 / 9): number {
  const oembed = (link.secure_media ?? link.media)?.oembed
  if (oembed?.width && oembed.height) return oembed.width / oembed.height
  const source = link.preview?.images[0]?.source
  return source && source.width > 0 && source.height > 0 ? source.width / source.height : fallback
}

type EmbedOptions = Pick<EmbedView, 'provider' | 'iframeSrc'> &
  Partial<Pick<EmbedView, 'aspectRatio' | 'height' | 'allow'>> & { poster?: ImageSet | null }

/** A permalink's address on reddit.com, and reddit.com itself for one that points elsewhere. */
function redditLink(permalink: string): string {
  const url = URL.parse(permalink, 'https://www.reddit.com')
  return url?.origin === 'https://www.reddit.com' ? url.href : 'https://www.reddit.com/'
}

/** A click-to-load embed for a post (rendered by `EmbedPreview`). */
export function embed(link: RedditLink, options: EmbedOptions): PostMedia {
  return {
    type: 'embed',
    poster: options.poster === undefined ? posterOf(link) : options.poster,
    embed: {
      provider: options.provider,
      title: link.title,
      iframeSrc: options.iframeSrc,
      aspectRatio: options.aspectRatio ?? aspectOf(link),
      height: options.height ?? null,
      allow: options.allow ?? VIDEO_ALLOW,
      sandbox: EMBED_SANDBOX,
      // A provider may match the oEmbed player while the post's own URL is unusable.
      originalUrl:
        safeLinkUrl(link.url_overridden_by_dest ?? link.url) ?? redditLink(link.permalink),
    },
  }
}

/** The last non-empty path segment, e.g. `abc` for `/watch/abc/`. */
export function lastSegment(url: URL): string {
  return url.pathname.split('/').filter(Boolean).at(-1) ?? ''
}
