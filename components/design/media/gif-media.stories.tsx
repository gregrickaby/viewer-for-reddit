import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { GifMedia } from '@/components/design/media/gif-media'
import { boxOf, expectApprovedLook, interact, withMoves } from '@/components/design/story/play'
import { sampleImage, sampleVideo } from '@/components/design/story/sample-media'

const wide = sampleVideo('16-9')
const tall = sampleVideo('9-16')

const meta = preview.meta({
  title: 'Molecules/GIF',
  component: GifMedia,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 588 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    alt: 'A bumblebee on flowers',
    clip: wide.src,
    height: wide.height,
    poster: wide.poster,
    width: wide.width,
  },
})

/**
 * A GIF as a muted, looping clip with no control bar. The GIF label is the one control, always
 * visible: a press stops the clip and puts a play triangle before the word, and another press
 * plays it again.
 *
 * @summary a looping GIF clip whose GIF label stops and starts it
 */
export const Clip = meta.story({
  play: async ({ canvas, canvasElement, userEvent }) => {
    const video = canvasElement.querySelector('video')!
    await expect(video.muted).toBe(true)
    await expect(video.loop).toBe(true)
    await expect(video.controls).toBe(false)
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 8000 })
    const pause = canvas.getByRole('button', { name: 'Pause GIF' })
    await expect(pause).toBeVisible()
    await expect(pause).toHaveTextContent('GIF')
    await expect(pause.querySelector('svg')).toBeNull()
    await interact(async () => {
      await userEvent.click(pause)
      await waitFor(() => expect(video.paused).toBe(true))
      const play = canvas.getByRole('button', { name: 'Play GIF' })
      await expect(play.querySelector('svg')).not.toBeNull()
      await userEvent.click(play)
      await waitFor(() => expect(video.paused).toBe(false))
    })
  },
})

/** The stop and play run here, out of the sidebar, so the story above never leaves the playing clip it is named for. */
export const ClipStops = Clip.extend({
  name: 'Clip stops and plays',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await Clip.input.play?.(context)
  }),
})

/**
 * A portrait GIF in the same box: contained on black bars, 540px high at most.
 *
 * @summary a tall GIF clip on black bars
 */
export const Portrait = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    alt: 'A frozen waterfall',
    clip: tall.src,
    height: tall.height,
    poster: tall.poster,
    width: tall.width,
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(boxOf(canvasElement.querySelector('div > div')!).height).toBe(540))
  },
})

/**
 * A GIF that is only an image file (a still picture here, so it never moves). It shows its still
 * until it nears the screen, then the image; the GIF label swaps back to the still and gets its
 * play triangle.
 *
 * @summary an image-file GIF with a still to stop on
 */
export const ImageFile = meta.story({
  render: () => (
    <GifMedia
      alt="A fjord seen from a cliff top"
      height={wide.height}
      image={sampleImage('16-9').src}
      poster={wide.poster}
      width={wide.width}
    />
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const img = canvasElement.querySelector('img')!
    await waitFor(() => expect(img.getAttribute('src')).toBe(sampleImage('16-9').src))
    await waitFor(() => expect(img.complete).toBe(true))
    await expectApprovedLook(canvasElement, 'gif-label-at-rest', { forcedStates: false })
    await interact(async () => {
      await userEvent.click(canvas.getByRole('button', { name: 'Pause GIF' }))
      await waitFor(() => expect(img.getAttribute('src')).toBe(wide.poster))
      await waitFor(() => expect(img.complete).toBe(true))
      // The click leaves the label focused; the approved picture has no ring.
      ;(document.activeElement as HTMLElement | null)?.blur()
      await expectApprovedLook(canvasElement, 'gif-stopped', { forcedStates: false })
    })
  },
})

/** The stop runs here, out of the sidebar, so the story above never leaves the image it is named for. */
export const ImageFileStops = ImageFile.extend({
  name: 'Image file stops',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await ImageFile.input.play?.(context)
  }),
})

/**
 * The GIF under a post card's link, in a wrapper with `pointer-events: none`, as the card's
 * media box has. A click on the picture reaches the link beneath; the GIF label is the only
 * part that takes a click.
 *
 * @summary a GIF over a link, where only the label takes clicks
 */
export const UnderPostLink = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  render: (args) => (
    <div style={{ position: 'relative' }}>
      <a
        aria-label="Open the post"
        href="#post"
        onClick={(event) => event.preventDefault()}
        style={{ position: 'absolute', inset: 0 }}
      />
      <div style={{ pointerEvents: 'none', position: 'relative' }}>
        <GifMedia {...args} />
      </div>
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    const link = canvas.getByRole('link', { name: 'Open the post' })
    const video = canvasElement.querySelector('video')!
    const label = canvas.getByRole('button', { name: /GIF$/ })
    const centerOf = (element: Element) => {
      const { left, top, width, height } = element.getBoundingClientRect()
      return [left + width / 2, top + height / 2] as const
    }
    await expect(document.elementFromPoint(...centerOf(video))).toBe(link)
    await expect(document.elementFromPoint(...centerOf(label))).toBe(label)
  },
})
