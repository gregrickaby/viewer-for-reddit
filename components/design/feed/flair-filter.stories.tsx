import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { FlairFilter } from '@/components/design/feed/flair-filter'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Molecules/Flair filter',
  component: FlairFilter,
  args: { clearHref: '/r/ferngrowers', label: 'Highlight' },
})

/**
 * Over a community's feed while it shows one flair's posts.
 *
 * @summary the flair that is on, and the way back
 */
export const On = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Highlight')).toBeVisible()
    await expect(canvas.getByRole('link', { name: 'Show all posts' })).toHaveAttribute(
      'href',
      '/r/ferngrowers',
    )
  },
})

/**
 * The chip in the flair's own color, as the community's sidebar lists it.
 *
 * @summary a flair with a color
 */
export const WithColor = meta.story({
  name: 'With color',
  args: { color: { backgroundColor: '#ffd635', textColor: 'dark' } },
  play: async ({ canvas }) => {
    const chip = canvas.getByText('Highlight')
    await expect(getComputedStyle(chip).backgroundColor).toBe('rgb(255, 214, 53)')
  },
})

/**
 * A long flair is cut short, and the way back stays whole.
 *
 * @summary a very long flair
 */
export const LongName = meta.story({
  name: 'Long name',
  tags: HIDDEN,
  args: {
    label: 'Identification help needed for a houseplant that is not in any of the usual guides',
  },
  globals: { viewport: { value: 'phone' } },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('link', { name: 'Show all posts' })).toBeVisible()
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
  },
})
