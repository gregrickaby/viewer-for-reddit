import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  pressKeys,
  atRest,
} from '@/components/design/story/play'
import { Toast } from '@/components/design/ui/toast'

/** The bar fades in, so wait for it to finish. */
async function shown(canvasElement: HTMLElement) {
  const bar = canvasElement.querySelector<HTMLElement>('[data-tone]')!
  await atRest(bar)
  await waitFor(() => expect(getComputedStyle(bar).opacity).toBe('1'))
}

const meta = preview.meta({
  title: 'Molecules/Toast',
  component: Toast,
  args: { message: 'Link copied', tone: 'success', onClose: fn() },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 343 }}>
        <Story />
      </div>
    ),
  ],
})

/**
 * Something worked: a tick, the words and Close. The bar is near-black in light and white in
 * dark, so it never looks like another card.
 *
 * @summary a success message
 */
export const Success = meta.story({
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    await shown(canvasElement)
    const bar = canvasElement.querySelector<HTMLElement>('[data-tone="success"]')!
    await expect(getComputedStyle(bar).backgroundColor).toBe(
      byTheme('rgb(14, 17, 19)', 'rgb(255, 255, 255)'),
    )
    await expect(boxOf(bar).height).toBe(48)
    const close = canvas.getByRole('button', { name: 'Close notification' })
    await expect(boxOf(close)).toEqual({ width: 32, height: 32 })
    await expectTapArea(close)
    await expectApprovedLook(canvasElement, 'toast-success', { element: bar, forcedStates: false })
    await userEvent.click(close)
    await expect(args.onClose).toHaveBeenCalledTimes(1)
  },
})

/**
 * Something failed: a red alert icon.
 *
 * @summary an error message
 */
export const ErrorState = meta.story({
  name: 'Error',
  args: { message: "Couldn't share this post.", tone: 'error' },
  play: async ({ canvas, canvasElement }) => {
    await shown(canvasElement)
    await expect(canvas.getByText("Couldn't share this post.")).toBeVisible()
    const icon = canvasElement.querySelector('[data-tone="error"] > svg')!
    await expect(getComputedStyle(icon).color).toBe(byTheme('rgb(255, 79, 64)', 'rgb(188, 1, 23)'))
    await expectApprovedLook(canvasElement, 'toast-error', {
      element: canvasElement.querySelector<HTMLElement>('[data-tone]')!,
      forcedStates: false,
    })
  },
})

/**
 * Long text wraps and is never cut.
 *
 * @summary a long message wraps
 */
export const LongText = meta.story({
  name: 'Long text',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    message: 'Reddit took too long to answer. Reload to see whether it went through.',
    tone: 'error',
  },
  play: async ({ canvasElement }) => {
    await shown(canvasElement)
    const bar = canvasElement.querySelector<HTMLElement>('[data-tone]')!
    await expect(boxOf(bar).height).toBeGreaterThan(48)
    await expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth)
  },
})

/**
 * Close takes keyboard focus, with a ring that shows on the bar.
 *
 * @summary keyboard focus on Close
 */
export const CloseFocused = meta.story({
  name: 'Keyboard focus on Close',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvas }) => {
    const close = canvas.getByRole('button', { name: 'Close notification' })
    if (await pressKeys('{Tab}')) {
      // Safari's Tab passes buttons by; Option+Tab reaches them.
      if (document.activeElement !== close) await pressKeys('{Alt>}{Tab}{/Alt}')
      await expect(close).toHaveFocus()
      await expect(getComputedStyle(close).outlineColor).toBe(
        byTheme('rgb(2, 185, 251)', 'rgb(1, 102, 141)'),
      )
    }
  },
})
