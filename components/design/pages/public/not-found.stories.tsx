import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { atLargeText, expectFitsPhone, expectScreen } from '@/components/design/story/screen-checks'
import { MissingPage } from '@/components/site/missing-page'

const meta = preview.meta({
  title: 'Pages/Not found, public',
  component: MissingPage,
  parameters: { layout: 'fullscreen' },
})

/** @summary an address the site doesn't have */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('heading', { level: 1 })).toBeVisible()
    await expectScreen(canvasElement, { framed: true })
  },
})

/** @summary an address the site doesn't have on a phone with text at 200% */
export const LargeText = meta.story({
  name: 'Large text',
  tags: ['!dev', '!autodocs', '!manifest', 'webkit'],
  beforeEach: atLargeText,
  play: async ({ canvasElement }) => {
    // Pages lay out by the window's width, so only a phone-sized one can show this.
    if (matchMedia('(width < 32rem)').matches) await expectFitsPhone(canvasElement)
  },
})
