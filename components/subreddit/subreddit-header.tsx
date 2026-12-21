import { CommunityHeader, CommunityHeaderSkeleton } from '@/components/design/community-header'
import { FormattedText } from '@/components/design/formatted-text'
import { ListingTitle } from '@/components/feed/listing-feed'
import { SubscribeButton } from '@/components/islands/subscribe-button'
import { AddToMultiMenu } from '@/components/multi/add-to-multi-menu'
import { RedditHtml } from '@/components/reddit-html'
import { RedditRateLimitError } from '@/lib/reddit/errors'
import { optionalRead } from '@/lib/reddit/optional-read'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMyMultis, getSubreddit } from '@/lib/reddit/reads'
import type { SubredditView } from '@/lib/view-models'

import styles from './subreddit-header.module.css'

/**
 * The community banner, icon, name, member count and actions. A sibling boundary of the feed,
 * so each reveals as soon as its own Reddit call resolves.
 */
export async function SubredditHeader({ params }: { params: Promise<{ subreddit: string }> }) {
  const { subreddit: name } = await params
  let subreddit: SubredditView
  try {
    subreddit = await getSubreddit(name)
  } catch (error) {
    // The feed below shows why (private, quarantined, rate limited, …); the header just names it.
    if (!(error instanceof RedditRateLimitError)) handleReadError(error)
    return (
      <div className={styles.top}>
        <ListingTitle title={`r/${name}`} />
      </div>
    )
  }
  // The menu is optional: without multis (or if Reddit fails), the header still works.
  const multis = await optionalRead('subreddit-multis', getMyMultis, undefined)

  return (
    <div className={styles.top}>
      <CommunityHeader
        actions={
          <>
            {multis ? (
              <AddToMultiMenu
                label={`r/${subreddit.name}`}
                member={subreddit.name}
                multis={multis}
              />
            ) : null}
            <SubscribeButton
              design
              key={String(subreddit.subscribed)}
              kind="community"
              name={subreddit.name}
              subscribed={subreddit.subscribed}
            />
          </>
        }
        banner={subreddit.banner}
        color={subreddit.color}
        description={
          subreddit.description ? (
            <FormattedText place="post">
              <RedditHtml html={subreddit.description} />
            </FormattedText>
          ) : undefined
        }
        icon={subreddit.icon}
        members={subreddit.subscribers}
        name={subreddit.name}
        nsfw={subreddit.nsfw}
      />
    </div>
  )
}

export function SubredditHeaderSkeleton() {
  return (
    <div className={styles.top}>
      <CommunityHeaderSkeleton />
    </div>
  )
}
