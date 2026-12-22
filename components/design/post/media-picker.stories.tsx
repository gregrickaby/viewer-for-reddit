import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { MediaPicker, type PickedFile } from '@/components/design/post/media-picker'
import {
  ratioOf,
  sampleImage,
  sampleVideo,
  type RatioKey,
} from '@/components/design/story/sample-media'

function picture(id: string, key: RatioKey, more: Partial<PickedFile> = {}): PickedFile {
  return {
    id,
    name: `${ratioOf(key).subject}.jpg`,
    kind: 'image',
    status: 'done',
    progress: 100,
    caption: '',
    src: sampleImage(key).src,
    ...more,
  }
}

const meta = preview.meta({
  title: 'Molecules/Media picker',
  component: MediaPicker,
  args: {
    accept: 'image/png,image/jpeg,image/gif,image/webp,video/mp4,video/quicktime',
    items: [],
    onAdd: fn(),
    onCaption: fn(),
    onMove: fn(),
    onPoster: fn(),
    onRemove: fn(),
    onRetry: fn(),
  },
})

/** @summary nothing chosen yet: the drop area and its button */
export const Empty = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Add images or video' })).toBeVisible()
    await expect(canvas.queryByRole('list')).toBeNull()
  },
})

/** @summary a picture on its way, with its progress and Cancel */
export const Uploading = meta.story({
  args: { items: [picture('1', '4-3', { status: 'uploading', progress: 40 })] },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole('progressbar')).toHaveAttribute('value', '40')
    await userEvent.click(canvas.getByRole('button', { name: /^Cancel upload/ }))
    await expect(args.onRemove).toHaveBeenCalledWith('1')
  },
})

/** @summary one uploaded picture */
export const Uploaded = meta.story({
  name: 'One image',
  args: { items: [picture('1', '4-3')] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('img')).toBeVisible()
    await expect(canvas.queryByRole('textbox')).toBeNull()
  },
})

/** @summary two or more pictures: captions and buttons to reorder them */
export const Gallery = meta.story({
  args: {
    items: [picture('1', '4-3', { caption: 'On the deck' }), picture('2', '16-9')],
  },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^Move Black puppy.jpg down/ }))
    await expect(args.onMove).toHaveBeenCalledWith('1', 1)
    await expect(canvas.getAllByRole('textbox', { name: /^Caption for image/ })).toHaveLength(2)
  },
})

/** @summary a video with the poster taken from it */
export const Video = meta.story({
  args: {
    items: [
      {
        id: '1',
        name: 'bumblebee.mp4',
        kind: 'video',
        status: 'done',
        progress: 100,
        caption: '',
        src: sampleVideo('16-9').src,
      },
    ],
    poster: { status: 'done', src: sampleVideo('16-9').poster },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Poster ready.')).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Change poster' })).toBeVisible()
  },
})

/** @summary files that were turned down, and one that didn't upload */
export const Failed = meta.story({
  name: 'Errors',
  args: {
    rejected: ['notes.pdf: use a PNG, JPEG, GIF, WebP, MP4 or MOV file.'],
    items: [
      picture('1', '1-1', {
        status: 'error',
        error: 'That file is too large for Reddit (25 MB; the limit is 21 MB).',
      }),
    ],
  },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getAllByRole('alert')).toHaveLength(2)
    await userEvent.click(canvas.getByRole('button', { name: 'Try again' }))
    await expect(args.onRetry).toHaveBeenCalledWith('1')
  },
})
