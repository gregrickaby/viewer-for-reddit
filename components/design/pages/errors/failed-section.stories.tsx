import { expect, fn, waitFor } from 'storybook/test'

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
  render: () => <RateLimitedPanel endsAt={Date.now() + 90_000} seconds={90} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Try again' })
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(button)
    await expect(button).toHaveFocus()
    await expect(canvas.getByText(/^Try again in \d+ seconds\.$/)).toBeVisible()
    await expectScreen(canvasElement, { h1: 0 })
  },
})

/** @summary the wait ends, and Try again turns on */
export const RateLimitOver = meta.story({
  name: 'Rate limit over',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => <RateLimitedPanel endsAt={Date.now() + 2000} seconds={2} />,
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Try again' })
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled'), { timeout: 5000 })
    await expect(canvas.getByRole('status')).toHaveTextContent('You can try again now.')
  },
})
