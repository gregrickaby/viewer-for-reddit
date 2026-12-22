import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { HiddenPost } from '@/components/design/post/hidden-post'
import { boxOf, byTheme, expectApprovedLook, expectTapArea } from '@/components/design/story/play'
import { inColumn } from '@/components/design/story/post-card-kit'

const meta = preview.meta({
  title: 'Molecules/Hidden post',
  component: HiddenPost,
  parameters: { layout: 'fullscreen' },
  decorators: [inColumn],
})

/**
 * What a feed shows in place of a post after Hide: a 56px gray row with a hairline border, the
 * hide icon, "Post hidden", and an Undo button at the end. Undo is a submit button, so it works
 * without script.
 *
 * @summary the row that replaces a hidden post
 */
export const Default = meta.story({
  args: { action: '/unhide' },
  play: async ({ canvas, canvasElement }) => {
    const text = canvas.getByText('Post hidden')
    const row = text.parentElement!
    const undo = canvas.getByRole('button', { name: 'Undo' })
    await expect(boxOf(row).height).toBe(56)
    await expect(getComputedStyle(row).borderTopWidth).toBe('1px')
    await expect(getComputedStyle(text).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await expect(boxOf(row.querySelector('svg')!)).toEqual({ width: 24, height: 24 })
    await expect(undo).toHaveAttribute('type', 'submit')
    await expect(undo.getBoundingClientRect().right).toBeLessThanOrEqual(
      row.getBoundingClientRect().right,
    )
    await expect(canvas.queryByRole('alert')).toBeNull()
    await expectTapArea(undo)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectApprovedLook(canvasElement, 'hidden-post', { forcedStates: false })
  },
})

/**
 * Undo is running: the button is faded, reads as busy and takes no second press, and stays in the tab order.
 *
 * @summary Undo while it works
 */
export const Pending = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { action: '/unhide', pending: true },
  play: async ({ canvas }) => {
    const undo = canvas.getByRole('button', { name: 'Undo' })
    await expect(undo).toHaveAttribute('aria-disabled', 'true')
    await expect(undo).not.toBeDisabled()
    await expect(undo).toHaveAttribute('aria-busy', 'true')
    await expect(getComputedStyle(undo).pointerEvents).toBe('none')
  },
})

/**
 * Undo failed: the row stays, Undo works again, and a line under it says what to do.
 *
 * @summary Undo failed, with the message under the row
 */
export const UndoFailed = meta.story({
  name: 'Undo failed',
  args: { action: '/unhide', error: "Couldn't undo. Try again." },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent("Couldn't undo. Try again.")
    await expect(canvas.getByRole('button', { name: 'Undo' })).toBeEnabled()
  },
})
