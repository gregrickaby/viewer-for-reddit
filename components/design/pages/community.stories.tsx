import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommunityHeader } from '@/components/design/community/community-header'
import { CommunityHighlights } from '@/components/design/community/community-highlights'
import { FeedMore } from '@/components/design/feed/feed-more'
import { AppFrame, expectPage, FeedToolbar, PostList } from '@/components/design/story/page-frame'
import { sampleAvatar, sampleThumbnail } from '@/components/design/story/sample-media'
import { Button } from '@/components/design/ui/button'
import { FormattedText } from '@/components/design/ui/formatted-text'
import listing from '@/components/feed/listing-feed.module.css'
import { ListingBackLink } from '@/components/feed/listing-heading'
import subreddit from '@/components/subreddit/subreddit-header.module.css'

const PINNED = ['Read before posting', 'Weekly picture thread'].map((title, index) => ({
  author: { name: 'fernfan' },
  comments: 24,
  href: `/r/PugLife/comments/pin${index}/pinned`,
  id: `pin${index}`,
  thumbnail: sampleThumbnail(1),
  title,
  votes: 130,
}))

function Community({ closed = false }: { closed?: boolean }) {
  return (
    <AppFrame current={null}>
      <div className={listing.page}>
        <ListingBackLink href="/home">Home</ListingBackLink>
        <div className={subreddit.top}>
          {closed ? (
            <CommunityHeader
              banner={null}
              icon={null}
              members={null}
              name="PugLife"
              status={{ icon: 'lock', label: 'Private community' }}
            />
          ) : (
            <CommunityHeader
              actions={<Button variant="primary">Join</Button>}
              banner={null}
              description={
                <FormattedText place="post">
                  <p>Pictures and stories of pugs.</p>
                </FormattedText>
              }
              icon={sampleAvatar(1)}
              members={48200}
              name="PugLife"
            />
          )}
        </div>
        {closed ? null : (
          <>
            <FeedToolbar />
            <div>
              <CommunityHighlights items={PINNED} />
              <hr className={listing.divider} />
              <section aria-label="Posts" className={listing.feed}>
                <PostList byline />
                <FeedMore state="end" />
              </section>
            </div>
          </>
        )}
      </div>
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Community',
  component: Community,
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expectPage(canvasElement)
    await expect(canvas.getByRole('heading', { level: 1, name: /PugLife/ })).toBeVisible()
    await expect(canvas.getByRole('region', { name: 'Posts' })).toBeVisible()
  },
})

export const Closed = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { closed: true },
  play: async ({ canvas, canvasElement }) => {
    await expectPage(canvasElement)
    await expect(canvas.queryByRole('region', { name: 'Posts' })).toBeNull()
  },
})
