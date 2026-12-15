import 'server-only'

import { crosspostParent, type RedditLink } from '@/lib/reddit/schemas/link'
import type { PostMedia } from '@/lib/view-models'

import { resolveDirectFile } from './resolvers/direct-file'
import { resolveGallery } from './resolvers/gallery'
import { resolveLinkCard } from './resolvers/link-card'
import { resolveAnimatedVariants, resolveImage } from './resolvers/preview'
import { resolveProvider } from './resolvers/provider'
import { resolveRedditVideo, resolveVideoPreview } from './resolvers/reddit-video'

type Resolver = (link: RedditLink) => PostMedia | null

const NONE: PostMedia = { type: 'none' }

/**
 * The resolver chain; the first match wins. The numbers name each step, and
 * the resolver modules use the same ones. The oEmbed fallback (10) runs
 * inside the provider step (5), so a provider's own player beats Reddit's
 * silent transcode (6).
 */
const CHAIN: readonly Resolver[] = [
  (link) => (link.removed_by_category ? NONE : null), // 2
  resolveGallery, // 3
  resolveRedditVideo, // 4
  resolveProvider, // 5 and 10
  resolveVideoPreview, // 6
  resolveAnimatedVariants, // 7
  resolveDirectFile, // 8
  resolveImage, // 9
  (link) => (link.is_self ? NONE : null), // 11
]

/**
 * The richest media for a post, as a pure function of validated Reddit data.
 * Crossposts (resolver 1) resolve through their original post.
 */
export function resolveMedia(link: RedditLink): PostMedia {
  if (link.removed_by_category) return NONE
  const target = crosspostParent(link) ?? link

  for (const resolve of CHAIN) {
    const media = resolve(target)
    if (media) return media
  }

  return resolveLinkCard(target)
}
