import type { ReactNode } from 'react'

import { CommunityRow } from '@/components/design/community-row'
import { PersonRow } from '@/components/design/person-row'
import { SearchPost } from '@/components/design/search-post'
import sections from '@/components/design/search-section.module.css'
import { mapCompactCard, previewText } from '@/components/feed/map-post-card'
import { SubscribeButton } from '@/components/islands/subscribe-button'
import { AddToMultiMenu } from '@/components/multi/add-to-multi-menu'
import { isoTime, timeAgo } from '@/lib/format'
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
    const { gate, thumb } = mapCompactCard(post, { blurNsfw, now })
    const age = timeAgo(post.createdUtc, now)
    return (
      <SearchPost
        commentCount={post.numComments}
        community={post.subreddit}
        communityColor={post.communityColor}
        communityHref={`/r/${post.subreddit}`}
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
        time={age === 'now' ? 'just now' : `${age} ago`}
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
  items,
  multis,
  panel = false,
}: {
  items: SubredditView[]
  multis?: MultiView[]
  panel?: boolean
}) {
  return items.map((item) =>
    item.kind === 'user' ? (
      <SearchPersonRows items={[item]} key={item.fullname} panel={panel} />
    ) : (
      <CommunityRow
        color={item.color}
        description={previewText(item.description)}
        href={item.href}
        join={
          <div className={styles.actions}>
            {multis ? (
              <AddToMultiMenu label={`r/${item.name}`} member={item.name} multis={multis} />
            ) : null}
            <SubscribeButton
              design
              key={String(item.subscribed)}
              kind="community"
              name={item.name}
              plain
              subscribed={item.subscribed}
            />
          </div>
        }
        key={item.fullname}
        members={item.subscribers}
        name={item.name}
        panel={panel}
        src={item.icon}
      />
    ),
  )
}

/** The person rows. The side panel's rows have no Follow button, as reddit.com's rail has none. */
export function SearchPersonRows({
  items,
  panel = false,
}: {
  items: SubredditView[]
  panel?: boolean
}) {
  return items.map((item) => (
    <PersonRow
      follow={
        panel ? null : (
          <SubscribeButton
            design
            key={String(item.subscribed)}
            kind="user"
            name={item.name}
            plain
            subscribed={item.subscribed}
          />
        )
      }
      href={item.href}
      karma={item.karma ?? null}
      key={item.fullname}
      name={item.name}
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
