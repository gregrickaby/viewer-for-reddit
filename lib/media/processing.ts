import 'server-only'

import type { RedditLink } from '@/lib/reddit/schemas/link'
import { MediaMetadataItem } from '@/lib/reddit/schemas/media'

/**
 * What an upload still lacks while Reddit works on it: a gallery's pictures, or a video's player.
 * Null for media that failed, and for any other post.
 */
export function processingMedia(link: RedditLink): 'gallery' | 'video' | null {
  if (link.removed_by_category) return null
  if (link.is_gallery) {
    const metadata = link.media_metadata ?? {}
    const statuses = (link.gallery_data?.items ?? []).map(
      ({ media_id }) => MediaMetadataItem.safeParse(metadata[media_id]).data?.status,
    )
    if (statuses.includes('failed')) return null
    return statuses.length === 0 || statuses.some((status) => status !== 'valid') ? 'gallery' : null
  }
  const video = link.secure_media?.reddit_video ?? link.media?.reddit_video
  // Not `domain`: until the video is ready, Reddit gives the post's own address there.
  const uploaded = link.is_video && URL.parse(link.url ?? '')?.hostname === 'v.redd.it'
  return uploaded && !video ? 'video' : null
}
