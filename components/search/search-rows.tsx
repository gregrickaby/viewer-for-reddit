import type { ReactNode } from 'react'

import { CommunityRow } from '@/components/design/community/community-row'
import { PersonRow } from '@/components/design/people/person-row'
import { SearchPost } from '@/components/design/search/search-post'
import sections from '@/components/design/search/search-section.module.css'
import { mapCompactCard, thumbnailOf } from '@/components/feed/map-post-card'
import { previewText } from '@/components/feed/preview-text'
import { SubscribeButton } from '@/components/islands/subscribe-button'
import { AddToMultiMenu } from '@/components/multi/add-to-multi-menu'
import { communityPath, isoTime, taglineOf, timeAgo } from '@/lib/format'
import type { ListItem, MultiView, PostView, SubredditView } from '@/lib/view-models'

import styles from './search-rows.module.css'

/** The post rows of the page and of each page the infinite feed appends. */
export function SearchPostRows({
  blurNsfw,
  items,
  now,
}: {
  blurNsfw: boolean
  items: ListItem[]
  now: number
}) {
  const seen = new Set<string>()
  const posts = items.flatMap((item): PostView[] => {
    if (item.kind !== 'post' || seen.has(item.post.id)) return []
    seen.add(item.post.id)
    return [item.post]
  })

  return posts.map((post) => {
    const { gate } = mapCompactCard(post, { blurNsfw, now })
    const thumb = post.removal === null ? thumbnailOf(post) : null
    return (
      <SearchPost
        commentCount={post.numComments}
        community={post.subreddit}
        communityBlurred={blurNsfw && post.communityNsfw}
        communityColor={post.communityColor}
        communityHref={communityPath(post.subreddit)}
        communitySrc={post.communityIcon}
        dateTime={isoTime(post.createdUtc)}
        gate={gate}
        href={post.permalink}
        key={post.id}
        nsfw={post.flags.nsfw}
        postId={post.id}
        score={post.hideScore ? null : post.score}
        spoiler={post.flags.spoiler}
        thumb={thumb}
        time={timeAgo(post.createdUtc, now)}
        title={post.title}
      />
    )
  })
}

/**
 * The community rows. Each has Join; `multis` adds the "+ Multi" menu, on the tab
 * that lists communities. A person's profile in the results is drawn as a person row.
 */
export function SearchCommunityRows({
  blurNsfw,
  items,
  multis,
  panel = false,
}: {
  blurNsfw: boolean
  items: SubredditView[]
  multis?: MultiView[]
  panel?: boolean
}) {
  return items.map((item) =>
    item.kind === 'user' ? (
      <SearchPersonRows blurNsfw={blurNsfw} items={[item]} key={item.fullname} panel={panel} />
    ) : (
      <CommunityRow
        blurred={blurNsfw && item.nsfw}
        color={item.color}
        description={previewText(item.description)}
        href={item.href}
        join={
          <div className={styles.actions}>
            {multis ? (
              <AddToMultiMenu label={`r/${item.name}`} member={item.name} multis={multis} />
            ) : null}
            <SubscribeButton kind="community" name={item.name} plain subscribed={item.subscribed} />
          </div>
        }
        key={item.fullname}
        members={item.subscribers}
        name={item.name}
        nsfw={item.nsfw}
        panel={panel}
        src={item.icon}
        tagline={taglineOf(item.title, item.name)}
      />
    ),
  )
}

/** The person rows. The side panel's rows have no Follow button, as reddit.com's rail has none. */
export function SearchPersonRows({
  blurNsfw,
  items,
  panel = false,
}: {
  blurNsfw: boolean
  items: SubredditView[]
  panel?: boolean
}) {
  return items.map((item) => (
    <PersonRow
      blurred={blurNsfw && item.nsfw}
      follow={
        panel ? null : (
          <SubscribeButton kind="user" name={item.name} plain subscribed={item.subscribed} />
        )
      }
      href={item.href}
      karma={item.karma ?? null}
      key={item.fullname}
      name={item.name}
      nsfw={item.nsfw}
      panel={panel}
      src={item.icon}
    />
  ))
}

/** The list the rows of one tab sit in, with the hairlines a `SearchSection` draws. */
export function SearchList({ children }: { children: ReactNode }) {
  return (
    <ul className={sections.list} role="list">
      {children}
    </ul>
  )
}
