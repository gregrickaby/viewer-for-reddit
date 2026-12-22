import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { expectScreen } from '@/components/design/story/screen-checks'
import { RateLimitedPanel } from '@/components/errors/rate-limited-panel'
import { SectionError } from '@/components/errors/section-error'

const meta = preview.meta({
  title: 'Pages/Failed section',
  component: SectionError,
  args: { headingLevel: 1, onRetry: fn(), title: "Couldn't load this post" },
})

/**
 * A post page whose read failed: the message is all the page shows.
 *
 * @summary a section whose read failed
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(
      canvas.getByRole('heading', { level: 1, name: "Couldn't load this post" }),
    ).toBeVisible()
    await expectScreen(canvasElement)
  },
})

/** @summary a read Reddit asked to wait for */
export const RateLimited = meta.story({
  name: 'Rate limited',
  render: () => <RateLimitedPanel seconds={90} />,
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('button', { name: 'Try again' })).toBeVisible()
    await expectScreen(canvasElement, { h1: 0 })
  },
})
