import type { Metadata } from 'next'
import { Suspense } from 'react'

import { FilterBox } from '@/components/design/search/filter-box'
import { EmptyState } from '@/components/design/ui/empty-state'
import { ListRowSkeleton } from '@/components/design/ui/list-row-skeleton'
import { Tabs } from '@/components/design/ui/tabs'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { readFailure } from '@/components/feed/read-failure'
import { FeedError } from '@/components/islands/feed-error'
import { ContentReveal, PageTransition } from '@/components/motion/transitions'
import { PhoneLinks } from '@/components/shell/phone-links'
import { SubscriptionRows } from '@/components/subscriptions/subscription-rows'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getMyMultis, getMySubscriptions } from '@/lib/reddit/reads'
import { getSettings } from '@/lib/settings'
import { href, parseText, pick, SUBSCRIPTION_TABS, type SubscriptionTab } from '@/lib/url-state'
import type { SubredditView } from '@/lib/view-models'

import styles from './page.module.css'

export const metadata: Metadata = { title: 'Subscriptions' }

const LABELS: Record<SubscriptionTab, string> = { communities: 'Communities', people: 'People' }

async function Subscriptions({ searchParams }: Pick<PageProps<'/subreddits'>, 'searchParams'>) {
  const params = await searchParams
  const tab = pick(SUBSCRIPTION_TABS, params.tab)
  const q = parseText(params.q, 50)
  let all: SubredditView[]
  try {
    all = await getMySubscriptions()
  } catch (error) {
    return readFailure(error)
  }
  const multis = await optionalRead('subscriptions-multis', getMyMultis, undefined)

  const kind = tab === 'people' ? 'user' : 'community'
  const needle = q.toLowerCase()
  const items = all.filter(
    (item) =>
      item.kind === kind &&
      (!needle ||
        item.name.toLowerCase().includes(needle) ||
        item.title.toLowerCase().includes(needle)),
  )
  const counts = {
    communities: all.filter((item) => item.kind === 'community').length,
    people: all.filter((item) => item.kind === 'user').length,
  }
  const blurNsfw = items.some((item) => item.nsfw) && (await getSettings()).blurNsfw
  const noun = LABELS[tab].toLowerCase()

  return (
    <>
      <div className={styles.toolbar}>
        <Tabs
          label="Subscription types"
          tabs={SUBSCRIPTION_TABS.map((value) => ({
            href: href('/subreddits', {
              tab: value === 'communities' ? null : value,
              q: q || null,
            }),
            label: `${LABELS[value]} (${counts[value]})`,
            current: value === tab,
          }))}
        />
        <FilterBox
          action="/subreddits"
          clearHref={href('/subreddits', { tab: tab === 'people' ? tab : null })}
          fields={tab === 'people' ? { tab } : undefined}
          label={`Filter ${noun}`}
          placeholder={`Filter ${noun}`}
          value={q}
        />
      </div>
      <section aria-label={LABELS[tab]}>
        <ContentReveal contentKey={`${tab}:${q}`}>
          {items.length > 0 ? (
            <SubscriptionRows blurNsfw={blurNsfw} items={items} multis={multis} />
          ) : (
            <EmptyState title={q ? `No matches for "${q}"` : `No ${noun} yet`}>
              {tab === 'people'
                ? 'Follow people from their profiles.'
                : 'Search for communities to join.'}
            </EmptyState>
          )}
        </ContentReveal>
      </section>
    </>
  )
}

export default function SubscriptionsPage({ searchParams }: PageProps<'/subreddits'>) {
  return (
    <PageTransition>
      <div className={styles.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle title="Subscriptions" />
        <PhoneLinks />
        <FeedError title="Couldn't load your subscriptions">
          <Suspense
            fallback={
              <>
                <div aria-hidden="true" className={styles.toolbar}>
                  <span className={`skeleton ${styles.toolbarSkeleton}`} />
                </div>
                <ListRowSkeleton />
              </>
            }
          >
            <Subscriptions searchParams={searchParams} />
          </Suspense>
        </FeedError>
      </div>
    </PageTransition>
  )
}
