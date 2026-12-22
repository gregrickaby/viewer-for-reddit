import type { ReactNode } from 'react'

import { coverLabel, PostMedia } from '@/components/design/post/post-card'
import { mapPostCard } from '@/components/feed/map-post-card'
import type { PostView } from '@/lib/view-models'

/** A post this old that still has no media isn't waiting for it. */
const PROCESSING_WINDOW_SECONDS = 10 * 60

/** What a young post still waits on from Reddit, or null. `now` is in milliseconds. */
export function pendingKind(post: PostView, now: number): 'gallery' | 'video' | null {
  return now / 1000 - post.createdUtc < PROCESSING_WINDOW_SECONDS ? (post.processing ?? null) : null
}

/** What a poll says about a processing post: its media once ready, else whether to ask again. */
export interface PendingMediaResult {
  node: ReactNode
  pending: boolean
}

export function drawPendingMedia(
  post: PostView,
  blurNsfw: boolean,
  now: number,
): PendingMediaResult {
  if (post.media.type === 'link' || post.media.type === 'none') {
    return { node: null, pending: pendingKind(post, now) !== null }
  }
  const card = mapPostCard(post, { blurNsfw, layout: 'post', now })
  return {
    node: (
      <PostMedia {...card} label={coverLabel(post.flags.nsfw, post.flags.spoiler)} layout="post" />
    ),
    pending: false,
  }
}
