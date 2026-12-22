import preview from '@/.storybook/preview'
import styles from '@/app/(app)/subreddits/page.module.css'
import { FilterBox } from '@/components/design/search/filter-box'
import { AppFrame, expectPage } from '@/components/design/story/page-frame'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import { ListRow, ListRows } from '@/components/design/ui/list-row'
import { ListRowSkeleton } from '@/components/design/ui/list-row-skeleton'
import { Tabs } from '@/components/design/ui/tabs'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'
import { PhoneLinks } from '@/components/shell/phone-links'

const TABS = ['Communities (3)', 'People (1)'].map((label, index) => ({
  current: index === 0,
  href: `/subreddits?tab=${index}`,
  label,
}))

function Screen({ state = 'list' }: { state?: 'list' | 'loading' | 'empty' }) {
  return (
    <AppFrame current="communities">
      <div className={styles.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle title="Subscriptions" />
        <PhoneLinks />
        {state === 'loading' ? (
          <ListRowSkeleton />
        ) : (
          <>
            <div className={styles.toolbar}>
              <Tabs label="Subscription types" tabs={TABS} />
              <FilterBox
                action="/subreddits"
                label="Filter communities"
                placeholder="Filter communities"
              />
            </div>
            <section aria-label="Communities">
              {state === 'empty' ? (
                <EmptyState title="No communities yet">Search for communities to join.</EmptyState>
              ) : (
                <ListRows>
                  {['DogTraining', 'Photography', 'PugLife'].map((name, index) => (
                    <ListRow
                      actions={<Button variant="secondary">Joined</Button>}
                      community
                      description="Pictures and stories from the community."
                      href={`/r/${name}`}
                      key={name}
                      name={`r/${name}`}
                      src={sampleAvatar(index + 1)}
                    />
                  ))}
                </ListRows>
              )}
            </section>
          </>
        )}
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Subscriptions',
  component: Screen,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Loading = meta.story({
  args: { state: 'loading' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Empty = meta.story({
  args: { state: 'empty' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
