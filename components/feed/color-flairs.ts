import 'server-only'

import { withFlairColor } from '@/lib/flair-colors'
import { getWidgetFlairs } from '@/lib/reddit/community-panel'
import { optionalRead } from '@/lib/reddit/optional-read'
import type { PostView } from '@/lib/view-models'

/**
 * A community's posts with their gray flairs colored as its sidebar lists them. Only a page that
 * draws the sidebar passes `read`, so the widgets are its own read and never another one.
 */
export async function colorPostFlairs(
  posts: PostView[],
  community: string,
  read = false,
): Promise<PostView[]> {
  if (!posts.some((post) => post.flair && !post.flair.backgroundColor)) return posts
  const known = await optionalRead('flair-colors', () => getWidgetFlairs(community, { read }), [])
  return posts.map((post) =>
    post.flair ? { ...post, flair: withFlairColor(post.flair, known) } : post,
  )
}
