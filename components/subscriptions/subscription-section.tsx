import styles from '@/app/(app)/subreddits/page.module.css'
import { FilterBox } from '@/components/design/search/filter-box'
import { EmptyState } from '@/components/design/ui/empty-state'
import { Tabs } from '@/components/design/ui/tabs'
import { readFailure } from '@/components/feed/read-failure'
import { Pulled } from '@/components/islands/pulled'
import { ContentReveal } from '@/components/motion/transitions'
import { SubscriptionRows } from '@/components/subscriptions/subscription-rows'
import { optionalRead } from '@/lib/reddit/optional-read'
import { getMyMultis, getMySubscriptions } from '@/lib/reddit/reads'
import { getSettings } from '@/lib/settings'
import { href, parseText, pick, SUBSCRIPTION_TABS, type SubscriptionTab } from '@/lib/url-state'
import type { SubredditView } from '@/lib/view-models'

const LABELS: Record<SubscriptionTab, string> = { communities: 'Communities', people: 'People' }

export async function SubscriptionSection({
  searchParams,
}: Pick<PageProps<'/subreddits'>, 'searchParams'>) {
  const params = await searchParams
  const tab = pick(SUBSCRIPTION_TABS, params.tab)
  const q = parseText(params.q, 50)
  let all: SubredditView[]
  try {
    all = await getMySubscriptions()
  } catch (error) {
    return readFailure(error)
  }
  return (
    <Pulled request={{ type: 'subreddits', tab, q }}>
      {await drawSubscriptions({ tab, q }, all)}
    </Pulled>
  )
}

/** The tabs, the filter and the rows: the server renders draw them, and so does a pull to refresh. */
export async function drawSubscriptions(
  { tab, q }: { tab: SubscriptionTab; q: string },
  all: SubredditView[],
) {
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
