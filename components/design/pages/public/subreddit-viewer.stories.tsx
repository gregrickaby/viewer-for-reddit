import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { atLargeText, expectFitsPhone, expectScreen } from '@/components/design/story/screen-checks'
import { SubredditViewerScreen } from '@/components/site/subreddit-viewer-screen'

const meta = preview.meta({
  title: 'Pages/Subreddit viewer',
  component: SubredditViewerScreen,
  parameters: { layout: 'fullscreen' },
})

/** @summary the subreddit viewer page */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const title = canvas.getByRole('heading', { level: 1 })
    await expect(title.previousElementSibling).toHaveTextContent('Subreddit viewer')
    await expect(getComputedStyle(title).fontFamily).toMatch(/reddit.?sans/i)
    await expectScreen(canvasElement, { framed: true })
  },
})

/** @summary the subreddit viewer page on a phone with text at 200% */
export const LargeText = meta.story({
  name: 'Large text',
  tags: ['!dev', '!autodocs', '!manifest', 'webkit'],
  beforeEach: atLargeText,
  play: async ({ canvasElement }) => {
    // Pages lay out by the window's width, so only a phone-sized one can show this.
    if (matchMedia('(width < 32rem)').matches) await expectFitsPhone(canvasElement)
  },
})
