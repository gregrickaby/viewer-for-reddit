import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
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
