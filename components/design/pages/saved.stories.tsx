import preview from '@/.storybook/preview'
import { ActivityComment } from '@/components/design/comments/activity-comment'
import { FeedToolbar, PostList, AppFrame, expectPage } from '@/components/design/story/page-frame'
import { EmptyState } from '@/components/design/ui/empty-state'
import { FormattedText } from '@/components/design/ui/formatted-text'
import { Tabs } from '@/components/design/ui/tabs'
import listing from '@/components/feed/listing-feed.module.css'
import { ListingBackLink, ListingTitle } from '@/components/feed/listing-heading'

const TABS = ['All', 'Posts', 'Comments'].map((label, index) => ({
  current: index === 0,
  href: `/saved?type=${label.toLowerCase()}`,
  label,
}))

function Screen({ empty = false }: { empty?: boolean }) {
  return (
    <AppFrame current="saved">
      <div className={listing.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <ListingTitle title="Saved" />
        <div className={listing.toolbar}>
          <Tabs label="Saved item types" tabs={TABS} />
        </div>
        <FeedToolbar sort={false} />
        {empty ? (
          <EmptyState title="Nothing saved yet">Posts and comments you save show here.</EmptyState>
        ) : (
          <section aria-label="Saved items" className={listing.feed}>
            <PostList count={2} />
            <ActivityComment
              author="fernfan"
              body={
                <FormattedText>
                  <p>Cut back the yellow fronds and let the soil dry out.</p>
                </FormattedText>
              }
              community={{ href: '/r/houseplants', name: 'houseplants' }}
              dateTime="2026-12-13T12:00:00.000Z"
              permalink="/r/houseplants/comments/abc123/x/k3x9a"
              postHref="/r/houseplants/comments/abc123/x"
              postTitle="Why do my fern tips turn brown every winter?"
              time="3d ago"
            />
          </section>
        )}
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Saved',
  component: Screen,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Empty = meta.story({
  args: { empty: true },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
