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
 * Draws the path and "Reddit Viewer" in the font file at ten times their size, baseline at
 * y=19.21, and compares the two pixel by pixel. The font is drawn large and unhinted, so a
 * system that rounds small text to whole pixels measures it the same.
 *
 * @summary the outlines compared with the font file's ink
 */
export const OutlinesMatchTheFont = meta.story({
  name: 'Outlines match the font',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvasElement }) => {
    const face = new FontFace('Wordmark check', `url("${font}")`, { weight: '700' })
    document.fonts.add(await face.load())
    const canvas = () => {
      const element = document.createElement('canvas')
      element.width = 1310
      element.height = 240
      return element.getContext('2d', { willReadFrequently: true })!
    }
    const outlines = canvas()
    outlines.scale(10, 10)
    outlines.fill(new Path2D(canvasElement.querySelector('path')!.getAttribute('d')!))
    const text = canvas()
    text.textRendering = 'geometricPrecision'
    text.fontKerning = 'normal'
    text.font = "700 200px 'Wordmark check'"
    text.fillText('Reddit Viewer', 0, 192.1)
    document.fonts.delete(face)

    const drawn = outlines.getImageData(0, 0, 1310, 240).data
    const wanted = text.getImageData(0, 0, 1310, 240).data
    let ink = 0
    let different = 0
    for (let alpha = 3; alpha < wanted.length; alpha += 4) {
      const inked = wanted[alpha]! > 127
      if (inked) ink++
      if (inked !== drawn[alpha]! > 127) different++
    }
    await expect(ink).toBeGreaterThan(0)
    // Anti-aliased edges differ by under 1% of the ink, and a missing letter by over 5%.
    await expect(different / ink).toBeLessThan(0.05)
  },
})
