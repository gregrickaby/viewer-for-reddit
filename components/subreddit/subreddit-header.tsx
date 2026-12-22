import {
  CommunityHeader,
  CommunityHeaderSkeleton,
} from '@/components/design/community/community-header'
import { FormattedText } from '@/components/design/ui/formatted-text'
import type { IconName } from '@/components/design/ui/icon'
import { ListingTitle } from '@/components/feed/listing-feed'
import { SubscribeButton } from '@/components/islands/subscribe-button'
import { AddToMultiMenu } from '@/components/multi/add-to-multi-menu'
import { RedditHtml } from '@/components/reddit-html'
import { RedditRateLimitError, type ForbiddenReason } from '@/lib/reddit/errors'
import { optionalRead } from '@/lib/reddit/optional-read'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMyMultis, getSubreddit } from '@/lib/reddit/reads'
import { getSettings } from '@/lib/settings'
import type { SubredditView } from '@/lib/view-models'

import styles from './subreddit-header.module.css'

/** The word and icon under a refused community's name. An unknown refusal has none. */
const REFUSALS: Record<ForbiddenReason, { icon: IconName; label: string } | undefined> = {
  private: { icon: 'lock', label: 'Private' },
  banned: { icon: 'subtract-circle', label: 'Banned' },
  quarantined: { icon: 'alert', label: 'Quarantined' },
  gold_only: { icon: 'lock', label: 'Premium only' },
  unknown: undefined,
}

/**
 * The community banner, icon, name, member count and actions. A sibling boundary of the feed,
 * so each reveals as soon as its own Reddit call resolves.
 */
export async function SubredditHeader({
  details,
  params,
}: {
  /** The page's read of the details, shared with its sort menus. */
  details?: Promise<SubredditView>
  params: Promise<{ subreddit: string }>
}) {
  const { subreddit: name } = await params
  let subreddit: SubredditView
  try {
    subreddit = await (details ?? getSubreddit(name))
  } catch (error) {
    // The feed below shows why (private, quarantined, rate limited, …); the header just names it.
    if (error instanceof RedditRateLimitError) {
      return (
        <div className={styles.top}>
          <ListingTitle compact title={`r/${name}`} />
        </div>
      )
    }
    return (
      <div className={styles.top}>
        <CommunityHeader
          banner={null}
          icon={null}
          members={null}
          name={name}
          status={REFUSALS[handleReadError(error)]}
        />
      </div>
    )
  }
  // The menu is optional: without multis (or if Reddit fails), the header still works.
  const multis = await optionalRead('subreddit-multis', getMyMultis, undefined)
  const blurred = subreddit.nsfw && (await getSettings()).blurNsfw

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
              kind="community"
              name={subreddit.name}
              subscribed={subreddit.subscribed}
            />
          </>
        }
        banner={subreddit.banner}
        blurred={blurred}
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
