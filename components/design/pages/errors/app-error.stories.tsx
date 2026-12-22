import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { AppErrorScreen } from '@/components/errors/app-error-screen'

const meta = preview.meta({
  title: 'Pages/App error',
  component: AppErrorScreen,
  args: { onRetry: fn() },
})

/** @summary a signed-in page that failed to draw */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('button', { name: 'Try again' })).toBeVisible()
    await expectScreen(canvasElement)
  },
})
