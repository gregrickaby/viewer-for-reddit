import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Wordmark } from '@/components/brand/wordmark'
import { boxOf } from '@/components/design/story/play'

// The file the outlines were drawn from.
const font = new URL('../../../assets/fonts/RedditSans-Bold.ttf', import.meta.url).href

const meta = preview.meta({
  title: 'Atoms/Wordmark',
  component: Wordmark,
  decorators: [
    // The color of the header's link.
    (Story) => (
      <div style={{ color: 'light-dark(var(--accent), var(--text-on-dark))' }}>
        <Story />
      </div>
    ),
  ],
})

/** @summary the site's name as the signed-in header draws it */
export const Name = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const drawn = canvasElement.querySelector('svg')!
    await expect(boxOf(drawn)).toEqual({ width: 131, height: 24 })
    await expect(getComputedStyle(drawn).fill).toBe(getComputedStyle(drawn).color)
    await expect(canvas.getByText('Reddit Viewer')).toHaveClass('visually-hidden')
  },
})

/**
 * The outlines cover the same ink as "Reddit Viewer" set in Reddit Sans Bold at 20px, with its
 * baseline at y=19.21.
 *
 * @summary the outlines measured against the font file
 */
export const OutlinesMatchTheFont = meta.story({
  name: 'Outlines match the font',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvasElement }) => {
    const face = new FontFace('Wordmark check', `url("${font}")`, { weight: '700' })
    document.fonts.add(await face.load())
    const context = document.createElement('canvas').getContext('2d')!
    const inkIn = (family: string) => {
      context.font = `700 20px ${family}`
      context.fontKerning = 'normal'
      const text = context.measureText('Reddit Viewer')
      return {
        left: -text.actualBoundingBoxLeft,
        width: text.actualBoundingBoxLeft + text.actualBoundingBoxRight,
        top: 19.21 - text.actualBoundingBoxAscent,
        height: text.actualBoundingBoxAscent + text.actualBoundingBoxDescent,
      }
    }
    const drawn = canvasElement.querySelector('path')!.getBBox()
    const reddit = inkIn("'Wordmark check'")
    await expect(Math.abs(drawn.x - reddit.left)).toBeLessThanOrEqual(0.5)
    await expect(Math.abs(drawn.width - reddit.width)).toBeLessThanOrEqual(0.5)
    await expect(Math.abs(drawn.y - reddit.top)).toBeLessThanOrEqual(0.5)
    await expect(Math.abs(drawn.height - reddit.height)).toBeLessThanOrEqual(0.5)
    document.fonts.delete(face)
  },
})
