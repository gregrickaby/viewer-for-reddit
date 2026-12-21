import type { Metadata } from 'next'
import { Suspense } from 'react'

import styles from '@/app/(app)/feed-page.module.css'
import { ActivityList } from '@/components/feed/activity-list'
import { FeedSkeleton } from '@/components/feed/feed-skeleton'
import feed from '@/components/feed/feed.module.css'
import { firstFullname } from '@/components/feed/item-list'
import { Pagination } from '@/components/feed/pagination'
import { SortTabs } from '@/components/feed/sort-tabs'
import { InfiniteFeed } from '@/components/islands/infinite-feed'
import { SectionError } from '@/components/islands/section-error'
import {
  ContentReveal,
  PageTransition,
  Reveal,
  SkeletonExit,
} from '@/components/motion/transitions'
import { ProfileHeader, ProfileHeaderSkeleton } from '@/components/profile/profile-header'
import { BackLink } from '@/components/ui/back-link'
import { Tabs } from '@/components/ui/tabs'
import { getUsername } from '@/lib/auth/session'
import { getProfile, getUserListing } from '@/lib/reddit/people'
import { handleReadError } from '@/lib/reddit/read-errors'
import { getMyMultis } from '@/lib/reddit/reads'
import { requestTime } from '@/lib/request-time'
import { getSettings } from '@/lib/settings'
import {
  feedKey,
  href,
  PAGE_SIZE,
  pageOffset,
  parseFeedQuery,
  pick,
  PROFILE_SORTS,
  PROFILE_TABS,
  type ProfileTab,
} from '@/lib/url-state'
import type { ListItem, Page, ProfileView } from '@/lib/view-models'

type Props = PageProps<'/user/[username]'>

const TAB_LABELS: Record<ProfileTab, string> = {
  overview: 'Overview',
  submitted: 'Posts',
  comments: 'Comments',
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params
  return { title: `u/${username}` }
}

async function Header({ params }: Pick<Props, 'params'>) {
  const { username } = await params
  let profile: ProfileView
  try {
    profile = await getProfile(username)
  } catch (error) {
    handleReadError(error)
    return null
  }
  const [viewer, multis] = await Promise.all([getUsername(), getMyMultis().catch(() => null)])
  return <ProfileHeader multis={multis} profile={profile} viewer={viewer} />
}

async function Activity({ params, searchParams }: Pick<Props, 'params' | 'searchParams'>) {
  const [{ username }, search] = await Promise.all([params, searchParams])
  const tab = pick(PROFILE_TABS, search.tab)
  const query = parseFeedQuery(search, PROFILE_SORTS)
  const base = `/user/${username}`
  const extra = { tab: tab === 'overview' ? null : tab }

  let page: Page<ListItem>
  try {
    page = await getUserListing(username, tab, query)
  } catch (error) {
    handleReadError(error)
    return (
      <div className={feed.notice}>
        <p className={feed.noticeTitle}>Reddit won&apos;t show this profile&apos;s activity</p>
      </div>
    )
  }
  const [{ blurNsfw, feedView }, now] = await Promise.all([getSettings(), requestTime()])

  return (
    <section aria-label="Activity" className={feed.feed}>
      <Tabs
        label="Profile sections"
        tabs={PROFILE_TABS.map((value) => ({
          href: href(base, { tab: value === 'overview' ? null : value }),
          label: TAB_LABELS[value],
          current: value === tab,
        }))}
      />
      <SortTabs base={base} extra={extra} query={query} sorts={PROFILE_SORTS} />
      <ContentReveal contentKey={`${tab}:${feedKey(query)}`}>
        <div className={feed.list}>
          <ActivityList
            blurNsfw={blurNsfw}
            empty={{
              title: 'Nothing here yet',
              detail: "This account hasn't posted anything here.",
            }}
            items={page.items}
            now={now}
            view={feedView}
          />
        </div>
      </ContentReveal>
      {page.after ? (
        <InfiniteFeed
          base={base}
          defaultSort="new"
          extra={extra}
          key={`${tab}:${feedKey(query)}:${blurNsfw}:${feedView}`}
          request={{
            source: { type: 'user', name: username, tab },
            sort: query.sort,
            t: query.t,
            after: page.after,
            count: pageOffset(query) + PAGE_SIZE,
            showSubreddit: true,
          }}
        />
      ) : null}
      <Pagination
        after={page.after}
        base={base}
        defaultSort="new"
        extra={extra}
        firstFullname={firstFullname(page.items)}
        infinite
        query={query}
      />
    </section>
  )
}

export default function ProfilePage({ params, searchParams }: Props) {
  return (
    <PageTransition>
      <div className={styles.page}>
        <BackLink href="/home">Home</BackLink>
        <SectionError title="Couldn't load this profile">
          <Suspense
            fallback={
              <SkeletonExit>
                <ProfileHeaderSkeleton />
              </SkeletonExit>
            }
          >
            <Reveal>
              <Header params={params} />
            </Reveal>
          </Suspense>
        </SectionError>
        <SectionError title="Couldn't load posts and comments">
          <Suspense
            fallback={
              <SkeletonExit>
                <FeedSkeleton />
              </SkeletonExit>
            }
          >
            <Reveal>
              <Activity params={params} searchParams={searchParams} />
            </Reveal>
          </Suspense>
        </SectionError>
      </div>
    </PageTransition>
  )
}
