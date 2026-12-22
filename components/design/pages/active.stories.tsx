import preview from '@/.storybook/preview'
import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'
import { FeedToolbar, PostList, AppFrame, expectPage } from '@/components/design/story/page-frame'
import listing from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'

function Screen({ loading = false }: { loading?: boolean }) {
  return (
    <AppFrame current={null}>
      <div className={listing.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle
          description="The busiest game, match, and daily threads of the last 12 hours. Open one and sort by New to see comments as they arrive."
          title="Active threads"
        />
        <FeedToolbar sort={false} />
        {loading ? (
          <FeedSkeleton />
        ) : (
          <section aria-label="Posts" className={listing.feed}>
            <PostList />
          </section>
        )}
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Active threads',
  component: Screen,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Loading = meta.story({
  args: { loading: true },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
