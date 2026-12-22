import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { FeedMore } from '@/components/design/feed/feed-more'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { AppFrame, expectPage, FeedToolbar, PostList } from '@/components/design/story/page-frame'
import { EmptyState } from '@/components/design/ui/empty-state'
import listing from '@/components/feed/listing-feed.module.css'

type State = 'feed' | 'loading' | 'empty' | 'failed'

function Home({ state = 'feed' }: { state?: State }) {
  return (
    <AppFrame>
      <div className={listing.page}>
        <h1 className="visually-hidden">Home</h1>
        {state === 'failed' ? (
          <EmptyState alert title="Couldn't load your home feed">
            Something went wrong. Try again.
          </EmptyState>
        ) : (
          <>
            <FeedToolbar />
            {state === 'loading' ? <FeedSkeleton /> : null}
            {state === 'empty' ? (
              <EmptyState title="Nothing here yet">
                There are no posts to show for this sort.
              </EmptyState>
            ) : null}
            {state === 'feed' ? (
              <section aria-label="Posts" className={listing.feed}>
                <PostList />
                <FeedMore state="end" />
              </section>
            ) : null}
          </>
        )}
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Home feed',
  component: Home,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expectPage(canvasElement)
    await expect(canvas.getByRole('region', { name: 'Posts' })).toBeVisible()
  },
})

export const Loading = meta.story({
  args: { state: 'loading' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Empty = meta.story({
  args: { state: 'empty' },
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Failed = meta.story({
  args: { state: 'failed' },
  play: async ({ canvas, canvasElement }) => {
    await expectPage(canvasElement)
    await expect(canvas.getByRole('alert')).toBeVisible()
  },
})
