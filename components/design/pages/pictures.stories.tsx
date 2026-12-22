import { expect, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PictureDialog } from '@/components/design/media/picture-dialog'
import { AppFrame, FeedToolbar, PostList } from '@/components/design/story/page-frame'
import { atRest } from '@/components/design/story/play'
import { sampleImage } from '@/components/design/story/sample-media'
import listing from '@/components/feed/listing-feed.module.css'

const ITEMS = (['4-3', '3-2', '16-9'] as const).map((key, index) => ({
  image: sampleImage(key),
  key,
  caption: index === 0 ? 'The puppy on the deck, first morning.' : undefined,
}))

function Pictures() {
  return (
    <AppFrame>
      <div className={listing.page}>
        <h1 className="visually-hidden">Home</h1>
        <FeedToolbar />
        <PostList count={2} />
      </div>
      <PictureDialog items={ITEMS} label="Photos from our week away" onClose={() => {}} open />
    </AppFrame>
  )
}

const meta = preview.meta({
  title: 'Pages/Full-screen pictures',
  component: Pictures,
  // The dialog covers the page, so the docs page would open every one.
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen' },
})

export const Default = meta.story({
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body)
    await waitFor(() => expect(body.getByRole('dialog')).toBeVisible())
    const page = canvasElement.ownerDocument.documentElement
    // The whole window, once it has grown into place.
    await atRest(body.getByRole('dialog'))
    await waitFor(() =>
      expect(
        Math.round(body.getByRole('dialog').getBoundingClientRect().width),
      ).toBeGreaterThanOrEqual(page.clientWidth),
    )
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth)
  },
})
