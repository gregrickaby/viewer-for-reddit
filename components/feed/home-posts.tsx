import { CompactPostCard } from '@/components/design/compact-post-card'
import { PostCard } from '@/components/design/post-card'
import { DesignSave } from '@/components/islands/design-save'
import { DesignVote } from '@/components/islands/design-vote'
import type { FeedView } from '@/lib/settings'
import type { PostView } from '@/lib/view-models'

import styles from './home-posts.module.css'
import { mapCompactCard, mapPostCard, type PostCardSlots } from './map-post-card'

/**
 * The islands are keyed on what the server sent, so a post whose vote or save changed elsewhere
 * (Reddit's truth after a reload, Next or Previous) starts from it instead of an old optimistic
 * state. Sharing and the post menu aren't wired yet: this is where they go.
 */
function slotsOf(post: PostView): PostCardSlots {
  return {
    save: <DesignSave fullname={post.fullname} key={String(post.saved)} saved={post.saved} />,
    vote: (
      <DesignVote
        disabled={post.flags.archived}
        fullname={post.fullname}
        hideScore={post.hideScore}
        key={`${post.likes}:${post.score}`}
        likes={post.likes}
        score={post.score}
      />
    ),
  }
}

/** Each post once, the first time it appears: Reddit's listings can repeat one. */
function unique(posts: PostView[]): PostView[] {
  const seen = new Set<string>()
  return posts.filter((post) => !seen.has(post.id) && seen.add(post.id))
}

/**
 * The `<li>`s of the Home feed: the first page and each page the infinite feed appends. Each
 * carries `data-fullname`, which is how `useFeedSpot` finds the post at the top of the screen.
 * `eagerFirst` loads the first post's gallery picture at once; only the first page asks for it.
 */
export function HomePosts({
  posts,
  view,
  blurNsfw,
  now,
  eagerFirst = false,
}: {
  posts: PostView[]
  view: FeedView
  blurNsfw: boolean
  now: number
  eagerFirst?: boolean
}) {
  return unique(posts).map((post, index) => {
    const options = { blurNsfw, now, slots: slotsOf(post) }
    return (
      <li className={styles.item} data-fullname={post.fullname} key={post.id}>
        {view === 'compact' ? (
          <CompactPostCard {...mapCompactCard(post, options)} />
        ) : (
          <PostCard {...mapPostCard(post, { ...options, priority: eagerFirst && index === 0 })} />
        )}
      </li>
    )
  })
}
