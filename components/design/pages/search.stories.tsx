import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import styles from '@/app/(app)/search/search-page.module.css'
import { CommunityRow } from '@/components/design/community/community-row'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { PersonRow } from '@/components/design/people/person-row'
import { SearchPanel, SearchPanelGroup } from '@/components/design/search/search-panel'
import { SearchPost } from '@/components/design/search/search-post'
import { SearchSection } from '@/components/design/search/search-section'
import { Breadcrumb } from '@/components/design/shell/breadcrumb'
import { AppFrame, expectPage } from '@/components/design/story/page-frame'
import { sampleAvatar, sampleThumbnail } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'
import { Tabs } from '@/components/design/ui/tabs'

const TABS = ['All', 'Posts', 'Communities', 'People'].map((label, index) => ({
  current: index === 0,
  href: `/search?q=fern&tab=${label.toLowerCase()}`,
  label,
}))

function communities(panel: boolean) {
  return ['houseplants', 'gardening'].map((name, index) => (
    <CommunityRow
      description="Plants indoors and out, and how to keep them alive."
      href={`/r/${name}`}
      join={<Button size="xs">Join</Button>}
      key={name}
      members={48200}
      name={name}
      panel={panel}
      src={sampleAvatar(index + 1)}
    />
  ))
}

function people(panel: boolean) {
  return (
    <PersonRow
      href="/user/fernfan"
      karma={1204}
      name="fernfan"
      panel={panel}
      src={sampleAvatar(3)}
    />
  )
}

function Screen({ state = 'results' }: { state?: 'results' | 'loading' | 'empty' }) {
  return (
    <AppFrame current="search">
      <div className={styles.page}>
        <div className={styles.back}>
          <Breadcrumb href="/home">Home</Breadcrumb>
        </div>
        <h1 className="visually-hidden">Search</h1>
        {state === 'loading' ? <FeedSkeleton /> : null}
        {state === 'empty' ? (
          <EmptyState title="Find communities, people, and posts">
            Search by name or topic, like &quot;typescript&quot; or &quot;houseplants&quot;.
          </EmptyState>
        ) : null}
        {state === 'results' ? (
          <div className={styles.layout}>
            <div className={styles.results}>
              <div className={styles.tabs}>
                <Tabs label="Search types" look="pill" tabs={TABS} />
              </div>
              <SearchSection title="Posts">
                {[1, 2, 3].map((n) => (
                  <SearchPost
                    commentCount={12}
                    community="houseplants"
                    communityHref="/r/houseplants"
                    communitySrc={sampleAvatar(1)}
                    dateTime="2026-12-16T10:00:00Z"
                    href={`/r/houseplants/comments/s${n}/fern_tips`}
                    key={n}
                    postId={`s${n}`}
                    score={5}
                    thumb={{ src: sampleThumbnail(1) }}
                    time="5d ago"
                    title="Why do my fern tips turn brown every winter?"
                  />
                ))}
              </SearchSection>
            </div>
            <div className={styles.side}>
              <SearchPanel>
                <SearchPanelGroup label="Related communities" title="Communities">
                  {communities(true)}
                </SearchPanelGroup>
                <SearchPanelGroup title="People">{people(true)}</SearchPanelGroup>
              </SearchPanel>
            </div>
          </div>
        ) : null}
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Search results',
  component: Screen,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  tags: ['webkit'],
  play: async ({ canvasElement }) => {
    await expectPage(canvasElement)
    const panel = canvasElement.querySelector('aside')!
    await expect(panel.checkVisibility()).toBe(matchMedia('(width >= 768px)').matches)
  },
})

export const Loading = meta.story({
  args: { state: 'loading' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Empty = meta.story({
  name: 'Nothing searched yet',
  args: { state: 'empty' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
