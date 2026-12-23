import {
  CommunityHeader,
  CommunityHeaderSkeleton,
} from '@/components/design/community/community-header'
import { FormattedText } from '@/components/design/ui/formatted-text'
import { REFUSALS } from '@/components/errors/refusals'
import { ListingTitle } from '@/components/feed/listing-heading'
import { SubscribeButton } from '@/components/islands/subscribe-button'
import { AddToMultiMenu } from '@/components/multi/add-to-multi-menu'
import { RedditHtml } from '@/components/reddit-html'
import { requireAuth } from '@/lib/auth/session'
import { communityName, taglineOf } from '@/lib/format'
import { isOwnProfile } from '@/lib/profile'
import { RedditRateLimitError } from '@/lib/reddit/errors'
import { profileMember } from '@/lib/reddit/names'
import { optionalRead } from '@/lib/reddit/optional-read'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMyMultis, getSubreddit } from '@/lib/reddit/reads'
import { getSettings } from '@/lib/settings'
import type { SubredditView } from '@/lib/view-models'

import styles from './subreddit-header.module.css'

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
          <ListingTitle compact title={communityName(name)} />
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
  const person = subreddit.kind === 'user'
  // Nobody can follow themselves.
  const own = person && isOwnProfile((await requireAuth()).username, subreddit.name)

  return (
    <div className={styles.top}>
      <CommunityHeader
        actions={
          <>
            {multis ? (
              <AddToMultiMenu
                label={`${person ? 'u/' : 'r/'}${subreddit.name}`}
                member={person ? profileMember(subreddit.name) : subreddit.name}
                multis={multis}
              />
            ) : null}
            {own ? null : (
              <SubscribeButton
                kind={subreddit.kind}
                name={subreddit.name}
                subscribed={subreddit.subscribed}
              />
            )}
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
        name={person ? `u_${subreddit.name}` : subreddit.name}
        nsfw={subreddit.nsfw}
        tagline={taglineOf(subreddit.title, subreddit.name)}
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
