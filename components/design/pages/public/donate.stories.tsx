import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { DonateScreen } from '@/components/site/donate-screen'

const meta = preview.meta({
  title: 'Pages/Donate',
  component: DonateScreen,
  parameters: { layout: 'fullscreen' },
})

/** @summary the Donate page */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const title = canvas.getByRole('heading', { level: 1 })
    await expect(title.previousElementSibling).toHaveTextContent('Support the project')
    await expect(getComputedStyle(title).fontFamily).toMatch(/reddit.?sans/i)
    await expectScreen(canvasElement, { framed: true })
  },
})
