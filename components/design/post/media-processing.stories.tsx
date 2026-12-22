import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { MediaProcessing } from '@/components/design/post/media-processing'

const meta = preview.meta({
  title: 'Molecules/Media processing',
  component: MediaProcessing,
  args: { kind: 'gallery' },
})

/** @summary a new gallery whose pictures aren't ready */
export const Pictures = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Reddit is processing the pictures.')).toBeVisible()
  },
})

/** @summary a new video that isn't ready */
export const Video = meta.story({
  args: { kind: 'video' },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Reddit is processing the video.')).toBeVisible()
  },
})
