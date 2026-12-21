import { CompactPostCard } from '@/components/design/compact-post-card'
import { PostCard } from '@/components/design/post-card'
import { DesignPostMenu } from '@/components/islands/design-post-menu'
import { DesignSave } from '@/components/islands/design-save'
import { DesignShare } from '@/components/islands/design-share'
import { DesignVote } from '@/components/islands/design-vote'
import { PostCardHost } from '@/components/islands/post-card-host'
import type { FeedView } from '@/lib/settings'
import type { PostView } from '@/lib/view-models'

import styles from './home-posts.module.css'
import { mapCompactCard, mapPostCard, type PostCardSlots } from './map-post-card'

/**
 * The islands are keyed on what the server sent, so a post whose vote or save changed elsewhere
 * (Reddit's truth after a reload, Next or Previous) starts from it instead of an old optimistic
 * state. The menu and the hidden state share a `PostCardHost` around the card.
 */
export function slotsOf(post: PostView): PostCardSlots {
  return {
    more: (
      <DesignPostMenu
        fullname={post.fullname}
        id={post.id}
        permalink={post.permalink}
        removal={post.removal}
      />
    ),
    save: <DesignSave fullname={post.fullname} key={String(post.saved)} saved={post.saved} />,
    share: <DesignShare permalink={post.permalink} title={post.title} />,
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
 * `byline` says whether a card names its community or its author. `eagerFirst` loads the first post's gallery picture at once; only the first page asks for it.
 */
export function HomePosts({
  posts,
  view,
  blurNsfw,
  now,
  eagerFirst = false,
  byline = 'community',
}: {
  posts: PostView[]
  view: FeedView
  blurNsfw: boolean
  now: number
  eagerFirst?: boolean
  /** Names the author in place of the community, for a community's own feed. */
  byline?: 'community' | 'author'
}) {
  return unique(posts).map((post, index) => {
    const options = { blurNsfw, byline, now, slots: slotsOf(post) }
    return (
      <li className={styles.item} data-fullname={post.fullname} key={post.id}>
        <PostCardHost fullname={post.fullname} id={post.id}>
          {view === 'compact' ? (
            <CompactPostCard {...mapCompactCard(post, options)} />
          ) : (
            <PostCard {...mapPostCard(post, { ...options, priority: eagerFirst && index === 0 })} />
          )}
        </PostCardHost>
      </li>
    )
  })
}
