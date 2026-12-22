import { Suspense } from 'react'

import { clearRecentPosts } from '@/app/actions/recent'
import {
  RecentPosts,
  RecentPostsSkeleton,
  type RecentPost,
} from '@/components/design/feed/recent-posts'
import { RecentRefresh } from '@/components/islands/recent-refresh'
import { formAction } from '@/lib/actions/form-action'
import { communityPath, isoTime, timeAgo } from '@/lib/format'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getRecentIds, getRecentPosts } from '@/lib/reddit/recent'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import type { PostView } from '@/lib/view-models'

import { thumbnailOf } from './map-post-card'

/** A post as a row of the box. Its picture is covered as the site's cards cover theirs. */
export function mapRecentPost(
  post: PostView,
  { blurNsfw, now }: { blurNsfw: boolean; now: number },
): RecentPost {
  const { flags } = post
  return {
    id: post.id,
    href: post.permalink,
    title: post.title,
    community: post.subreddit,
    communityHref: communityPath(post.subreddit),
    communitySrc: post.communityIcon,
    communityColor: post.communityColor,
    communityBlurred: blurNsfw && post.communityNsfw,
    time: timeAgo(post.createdUtc, now),
    dateTime: isoTime(post.createdUtc),
    score: post.hideScore ? null : post.score,
    comments: post.numComments,
    thumb: thumbnailOf(post),
    gate: flags.spoiler || (flags.nsfw && blurNsfw),
    nsfw: flags.nsfw,
    spoiler: flags.spoiler,
  }
}

/** The box for these posts, or nothing when there are none. */
export async function recentBox(posts: PostView[]) {
  if (posts.length === 0) return null
  const [{ blurNsfw }, now] = await Promise.all([getSettings(), requestTime()])
  return (
    <RecentPosts
      clearAction={formAction(clearRecentPosts)}
      posts={posts.map((post) => mapRecentPost(post, { blurNsfw, now }))}
    />
  )
}

async function Posts() {
  return recentBox(await optionalRead('recent-posts', () => getRecentPosts(), []))
}

/** Holds no place for a reader with nothing remembered. */
async function Remembered() {
  const ids = await optionalRead('recent-ids', getRecentIds, [])
  return (
    <RecentRefresh seen={ids.join('.')} stamp={await requestTime()}>
      {ids.length > 0 ? (
        <Suspense fallback={<RecentPostsSkeleton />}>
          <Posts />
        </Suspense>
      ) : null}
    </RecentRefresh>
  )
}

/** The box of recently opened posts, behind its own boundaries so the feed never waits. */
export function RecentSidebar() {
  return (
    <Suspense fallback={null}>
      <Remembered />
    </Suspense>
  )
}
