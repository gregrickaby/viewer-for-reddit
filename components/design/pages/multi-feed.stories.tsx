import preview from '@/.storybook/preview'
import { CustomFeedHeader } from '@/components/design/feed/custom-feed-header'
import { FeedToolbar, PostList, AppFrame, expectPage } from '@/components/design/story/page-frame'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { ButtonLink } from '@/components/design/ui/button'
import listing from '@/components/feed/listing-feed.module.css'

function Screen({ theirs = false }: { theirs?: boolean }) {
  const owner = theirs ? 'mossgarden' : 'fernfan'
  return (
    <AppFrame current={null}>
      <div className={listing.page}>
        <CustomFeedHeader
          actions={
            theirs ? undefined : (
              <ButtonLink href="/multis/cozy_corners" variant="secondary">
                Edit
              </ButtonLink>
            )
          }
          icon={sampleAvatar(1)}
          memberCount="3 communities"
          name="Cozy corners"
          owner={{ href: `/user/${owner}`, name: owner }}
        />
        <FeedToolbar />
        <section aria-label="Posts" className={listing.feed}>
          <PostList count={3} />
        </section>
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Custom feed',
  component: Screen,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  name: 'Your own',
  play: ({ canvasElement }) => expectPage(canvasElement),
})

export const Theirs = meta.story({
  name: "Someone else's",
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { theirs: true },
  play: ({ canvasElement }) => expectPage(canvasElement),
})
