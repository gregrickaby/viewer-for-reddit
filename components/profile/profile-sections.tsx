import { unstable_rethrow } from 'next/navigation'
import { Suspense } from 'react'

import { FeedMore } from '@/components/design/feed/feed-more'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { ProfileAbout } from '@/components/design/people/profile-about'
import { ProfileHeader, ProfileHeaderSkeleton } from '@/components/design/people/profile-header'
import { EmptyState } from '@/components/design/ui/empty-state'
import { Tabs } from '@/components/design/ui/tabs'
import { SuspendedProfile } from '@/components/errors/suspended-profile'
import { ActivityList } from '@/components/feed/activity-list'
import { ForbiddenPanel } from '@/components/feed/forbidden-panel'
import { ListingBackLink } from '@/components/feed/listing-heading'
import { rateLimited, refused } from '@/components/feed/read-failure'
import { FeedError } from '@/components/islands/feed-error'
import { FeedOptionsMenu, type FeedOption } from '@/components/islands/feed-options-menu'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { Pulled } from '@/components/islands/pulled'
import { SubscribeButton } from '@/components/islands/subscribe-button'
import { ContentReveal, Reveal, SkeletonExit } from '@/components/motion/transitions'
import { AddToMultiMenu } from '@/components/multi/add-to-multi-menu'
import { getUsername } from '@/lib/auth/session'
import { SORT_LABELS, TIME_RANGE_LABELS } from '@/lib/feed/sorts'
import { compactNumber, dateOnly } from '@/lib/format'
import { isOwnProfile, profileSection, redditAge } from '@/lib/profile'
import { RedditAuthError, RedditRateLimitError } from '@/lib/reddit/errors'
import { profileMember } from '@/lib/reddit/names'
import { getProfile, getSaved, getUserListing } from '@/lib/reddit/people'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMyMultis } from '@/lib/reddit/reads'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import {
  feedKey,
  href,
  nextHref,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  prevHref,
  PROFILE_SORTS,
  PROFILE_TABS,
  sortHref,
  TIME_RANGES,
  usesTimeRange,
  type FeedQuery,
  type ProfileTab,
} from '@/lib/url-state'
import type { ListItem, Page, ProfileView } from '@/lib/view-models'

import styles from './profile-page.module.css'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

/** The About panel and the header share one read of the profile, so it is taken once per page. */
type ProfileRead = { ok: true; profile: ProfileView } | { ok: false; error: unknown }

/** Reads the profile once and settles into a value, so a boundary never sees a bare rejection. */
export async function readProfile(params: Promise<{ username: string }>): Promise<ProfileRead> {
  const { username } = await params
  try {
    return { ok: true, profile: await getProfile(username) }
  } catch (error) {
    return { ok: false, error }
  }
}

const TAB_LABELS: Record<ProfileTab, string> = {
  overview: 'Overview',
  submitted: 'Posts',
  comments: 'Comments',
}

/** The order of the Feed options menu; the first of `PROFILE_SORTS` stays the default. */
const SORT_ORDER: (typeof PROFILE_SORTS)[number][] = ['hot', 'new', 'top']
const DEFAULT_SORT = PROFILE_SORTS[0]

/**
 * The viewer's multis for an optional menu. A failed read leaves the menu out, but a lost
 * session still signs out.
 */
async function readMultis() {
  try {
    return await getMyMultis()
  } catch (error) {
    unstable_rethrow(error)
    if (error instanceof RedditAuthError) handleReadError(error)
    return null
  }
}

/** The back link and the header: the person's picture, name and `u/name`. */
export async function ProfileTopSection({
  params,
  read,
}: {
  params: Promise<{ username: string }>
  read: Promise<ProfileRead>
}) {
  const [{ username }, result] = await Promise.all([params, read])
  if (!result.ok) {
    // The activity below says why (forbidden, rate limited), and the header still names the person.
    if (!(result.error instanceof RedditRateLimitError)) handleReadError(result.error)
    return <ProfileHeader avatar={null} name={username} />
  }
  const { profile } = result
  if (profile.kind === 'suspended') {
    return <SuspendedProfile name={profile.name} />
  }
  const { user } = profile
  const blurred = user.nsfw && (await getSettings()).blurNsfw
  return <ProfileHeader avatar={user.icon} blurred={blurred} name={user.name} nsfw={user.nsfw} />
}

export function ProfileTopFallback() {
  return (
    <SkeletonExit>
      <ProfileHeaderSkeleton />
    </SkeletonExit>
  )
}

export function ProfileBackLink() {
  return <ListingBackLink href="/home">Home</ListingBackLink>
}

/** Name, Follow, Karma, Reddit Age and the bio: a side panel from 768px, a folded box under it. */
export async function ProfileAboutSection({ read }: { read: Promise<ProfileRead> }) {
  const result = await read
  if (!result.ok || result.profile.kind === 'suspended') return null
  const { user } = result.profile
  const viewer = await getUsername()
  const own = isOwnProfile(viewer, user.name)
  const [multis, now] = await Promise.all([own ? null : readMultis(), requestTime()])

  return (
    <Reveal>
      <ProfileAbout
        bio={user.bio ?? undefined}
        cakeDay={dateOnly(user.createdUtc)}
        follow={
          own ? undefined : (
            <>
              <SubscribeButton kind="user" name={user.name} subscribed={user.followed} />
              {multis ? (
                <AddToMultiMenu
                  label={`u/${user.name}`}
                  member={profileMember(user.name)}
                  multis={multis}
                />
              ) : null}
            </>
          )
        }
        karma={compactNumber(user.karma.total)}
        karmaDetail={`${user.karma.post.toLocaleString('en')} post karma, ${user.karma.comment.toLocaleString('en')} comment karma`}
        name={user.name}
        redditAge={redditAge(user.createdUtc, now)}
      />
    </Reveal>
  )
}

export function ProfileAboutFallback() {
  return <div aria-hidden="true" className={`skeleton ${styles.aboutSkeleton}`} />
}

function ToolbarFallback() {
  return (
    <>
      <div aria-hidden="true" className={styles.toolbar}>
        <span className={`skeleton ${styles.toolbarSkeleton}`} />
      </div>
      <FeedSkeleton />
    </>
  )
}

export function ProfileBodyFallback() {
  return (
    <SkeletonExit>
      <ToolbarFallback />
    </SkeletonExit>
  )
}

/**
 * The tabs, the Feed options button and one page of activity. Saved is a tab only on your own
 * profile, and its address on anyone else's opens Overview without asking Reddit for saved items.
 */
export async function ProfileBodySection({
  params,
  read,
  searchParams,
}: {
  params: Promise<{ username: string }>
  read: Promise<ProfileRead>
  searchParams: SearchParams
}) {
  const [{ username }, search, viewer] = await Promise.all([params, searchParams, getUsername()])
  const own = isOwnProfile(viewer, username)
  const section = profileSection(search.tab, own)
  const saved = section.kind === 'saved'
  const tab = saved ? 'saved' : section.tab
  const base = `/user/${username}`
  const extra = { tab: tab === 'overview' ? null : tab }
  const query = parseFeedQuery(search, PROFILE_SORTS)
  const settings = await getSettings()
  const { feedView } = settings

  // The listing starts now, beside the profile read. A no-op handler keeps its failure from
  // going unhandled when a suspended profile never shows it; ProfileActivity still awaits it.
  const activity = saved ? getSaved('all', query) : getUserListing(username, section.tab, query)
  activity.catch(() => {})
  const result = await read
  if (result.ok && result.profile.kind === 'suspended') return null

  const tabs = [
    ...PROFILE_TABS.map((value) => ({
      href: href(base, { tab: value === 'overview' ? null : value }),
      label: TAB_LABELS[value],
      current: value === tab,
    })),
    ...(own ? [{ href: href(base, { tab: 'saved' }), label: 'Saved', current: saved }] : []),
  ]

  const sorts: FeedOption[] | null = saved
    ? null
    : SORT_ORDER.map((sort) => ({
        label: SORT_LABELS[sort],
        href: sortHref(base, sort, query.t, DEFAULT_SORT, extra),
        on: sort === query.sort,
      }))
  const ranges: FeedOption[] | null =
    saved || !usesTimeRange(query.sort)
      ? null
      : TIME_RANGES.map((range) => ({
          label: TIME_RANGE_LABELS[range],
          href: sortHref(base, query.sort, range, DEFAULT_SORT, extra),
          on: range === query.t,
        }))

  return (
    <>
      <div className={styles.tabs}>
        <Tabs label="Profile sections" look="pill" tabs={tabs} />
      </div>
      <div className={styles.toolbar}>
        <FeedOptionsMenu id="profile-options" ranges={ranges} sorts={sorts} view={feedView} />
      </div>
      <FeedError title="Couldn't load posts and comments">
        <Suspense fallback={<FeedSkeleton view={feedView} />}>
          <ProfileActivity
            activity={activity}
            query={query}
            section={saved ? 'saved' : section.tab}
            username={username}
          />
        </Suspense>
      </FeedError>
    </>
  )
}

async function ProfileActivity({
  activity,
  query,
  section,
  username,
}: {
  activity: Promise<Page<ListItem>>
  query: FeedQuery
  section: ProfileTab | 'saved'
  username: string
}) {
  const saved = section === 'saved'
  let page: Page<ListItem>
  try {
    page = await activity
  } catch (error) {
    if (error instanceof RedditRateLimitError) {
      return rateLimited(error)
    }
    const reason = handleReadError(error)
    return refused(
      reason,
      saved ? (
        <ForbiddenPanel reason={reason} />
      ) : (
        <EmptyState title="Reddit won't show this profile's activity">
          Reddit refused access to this page.
        </EmptyState>
      ),
    )
  }
  const request = { type: 'profile', username, section, query } as const
  return <Pulled request={request}>{await drawActivity(request, page)}</Pulled>
}

/** A page of a profile's activity: the server renders draw it, and so does a pull to refresh. */
export async function drawActivity(
  {
    username,
    section,
    query,
  }: { username: string; section: ProfileTab | 'saved'; query: FeedQuery },
  page: Page<ListItem>,
) {
  const saved = section === 'saved'
  const base = `/user/${username}`
  const extra = { tab: section === 'overview' ? null : section }
  const settings = await getSettings()
  const { blurNsfw, feedView } = settings
  const now = await requestTime()

  const first = page.items[0]
  const firstName = first
    ? first.kind === 'post'
      ? first.post.fullname
      : first.comment.fullname
    : ''
  const hasPrevious = pageOffset(query) > 0 && firstName !== ''
  const previous = hasPrevious
    ? prevHref(base, query, firstName, DEFAULT_SORT, extra)
    : pageOffset(query) > 0
      ? prevHref(base, { ...query, after: null, before: null, count: 0 }, '', DEFAULT_SORT, extra)
      : null
  const nav = (
    <nav aria-label="Pages" className={styles.pages}>
      {previous ? (
        <a className={styles.pageLink} href={previous} rel="prev">
          ← Previous
        </a>
      ) : (
        <span />
      )}
      {page.after ? (
        // The island loads the next page; this link is for readers without JavaScript.
        <noscript>
          <a
            className={styles.pageLink}
            href={nextHref(base, query, page.after, DEFAULT_SORT, extra)}
            rel="next"
          >
            Next →
          </a>
        </noscript>
      ) : null}
    </nav>
  )

  return (
    <section aria-label="Activity" className={styles.feed}>
      {/* A page can be empty and still have a next one, which the feed below loads. */}
      {first || !page.after ? (
        <ContentReveal contentKey={`${section}:${feedKey(query)}`}>
          <ActivityList
            blurNsfw={blurNsfw}
            empty={
              saved
                ? {
                    title: 'Nothing saved yet',
                    detail: 'Save posts and comments to find them here.',
                  }
                : { title: 'Nothing here yet', detail: "This account hasn't posted anything here." }
            }
            items={page.items}
            now={now}
            view={feedView}
          />
        </ContentReveal>
      ) : null}
      {page.after ? (
        <InfiniteFeed
          base={base}
          defaultSort={DEFAULT_SORT}
          extra={extra}
          key={`${section}:${feedKey(query)}:${blurNsfw}:${feedView}`}
          request={{
            source: saved
              ? { type: 'saved', filter: 'all' }
              : { type: 'user', name: username, tab: section },
            sort: query.sort,
            t: query.t,
            after: page.after,
            count: pageOffset(query) + PAGE_SIZE,
            shown: page.items.map((item) =>
              item.kind === 'post' ? item.post.fullname : item.comment.fullname,
            ),
          }}
        />
      ) : page.items.length > 0 ? (
        <FeedMore state="end" />
      ) : null}
      {previous ? nav : page.after ? <noscript>{nav}</noscript> : null}
    </section>
  )
}
