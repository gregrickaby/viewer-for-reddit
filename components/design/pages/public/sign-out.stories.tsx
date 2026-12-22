import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { SignOutScreen } from '@/components/site/sign-out-screen'

const meta = preview.meta({
  title: 'Pages/Sign out',
  component: SignOutScreen,
  args: { action: fn() },
  parameters: { layout: 'fullscreen' },
})

/** @summary the question before signing out */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('heading', { level: 1, name: 'Sign out?' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Sign out' })).toBeVisible()
    await expectScreen(canvasElement, { framed: true })
  },
})
