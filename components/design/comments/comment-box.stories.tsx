import { expect, fn, userEvent, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentBox } from '@/components/design/comments/comment-box'
import { boxOf, byTheme, pressKey, pressKeys } from '@/components/design/story/play'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
/** The part of a story that shows one case. */
function caseOf(canvasElement: HTMLElement, name: string) {
  return canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
}

const meta = preview.meta({
  title: 'Molecules/Comment box',
  component: CommentBox,
  args: {
    action: fn(),
    id: 'comment-box',
    label: 'Add a comment',
  },
})

const PLACEHOLDER = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const
const PAGE = ['rgb(255, 255, 255)', 'rgb(14, 17, 19)'] as const
const FOCUS = ['rgb(1, 102, 141)', 'rgb(2, 185, 251)'] as const
const DANGER = ['rgb(188, 1, 23)', 'rgb(255, 79, 64)'] as const

/**
 * An empty box at rest: one 42px pill with a 1px border and no buttons. The placeholder is in
 * the secondary text color, and the field's text is 16/20.
 *
 * @summary an empty comment box at rest
 */
export const AtRest = meta.story({
  name: 'At rest',
  play: async ({ canvas }) => {
    const textbox = canvas.getByRole('textbox', { name: 'Add a comment' })
    const box = textbox.parentElement!
    await expect(textbox).toHaveAttribute('name', 'text')
    await expect(textbox).toHaveAttribute('placeholder', 'Join the conversation')
    await expect(boxOf(box).height).toBe(42)
    await expect(getComputedStyle(box).borderRadius).toBe('20px')
    await expect(getComputedStyle(textbox).fontSize).toBe('16px')
    await expect(getComputedStyle(textbox).lineHeight).toBe('20px')
    await expect(getComputedStyle(textbox, '::placeholder').color).toBe(byTheme(...PLACEHOLDER))
    await expect(canvas.queryByRole('button', { name: 'Cancel' })).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'Comment' })).toBeNull()
  },
})

/**
 * Focus inside opens the box: the page's fill, the footer with Cancel and Comment, a 14/20 field
 * (16/20 on touch screens) at least 64px high, and a 2px focus ring 2px off the box.
 *
 * @summary the comment box open, with focus inside
 */
export const Focused = meta.story({
  tags: HIDDEN,
  play: async ({ canvas, userEvent }) => {
    const textbox = canvas.getByRole('textbox', { name: 'Add a comment' })
    await userEvent.click(textbox)
    await expect(textbox).toHaveFocus()
    await expect(canvas.getByRole('button', { name: 'Cancel' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Comment' })).toBeVisible()
    const box = textbox.parentElement!
    await expect(boxOf(box).height).toBe(106)
    await expect(getComputedStyle(box).backgroundColor).toBe(byTheme(...PAGE))
    await expect(getComputedStyle(box).outlineWidth).toBe('2px')
    await expect(getComputedStyle(box).outlineOffset).toBe('2px')
    await expect(getComputedStyle(box).outlineColor).toBe(byTheme(...FOCUS))
    const coarse = matchMedia('(pointer: coarse)').matches
    await expect(getComputedStyle(textbox).fontSize).toBe(coarse ? '16px' : '14px')
    await expect(getComputedStyle(textbox).lineHeight).toBe('20px')
    await expect(getComputedStyle(textbox).paddingTop).toBe('12px')
  },
})

/**
 * Typing opens the box too, and the buttons stay after focus leaves because the field holds
 * text.
 *
 * @summary the comment box open with text and no focus
 */
export const WithText = meta.story({
  name: 'With text',
  play: async ({ canvas, userEvent }) => {
    const textbox = canvas.getByRole('textbox', { name: 'Add a comment' })
    await userEvent.type(textbox, 'The fern looks rootbound.')
    await userEvent.click(document.body)
    await expect(textbox).not.toHaveFocus()
    await expect(textbox).toHaveValue('The fern looks rootbound.')
    await expect(canvas.getByRole('button', { name: 'Cancel' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Comment' })).toBeVisible()
    const coarse = matchMedia('(pointer: coarse)').matches
    await expect(getComputedStyle(textbox).fontSize).toBe(coarse ? '16px' : '14px')
  },
})

/** A click the browser makes itself, so focus moves as it does for a reader. */
async function realClick(element: Element) {
  if (!('__vitest_browser__' in globalThis)) return userEvent.click(element)
  const { page } = await import('vitest/browser')
  await page.elementLocator(element).click()
}

/**
 * Cancel is a reset button: pressing it clears the text and closes the box, by mouse, tap or
 * keyboard. A press on the box opens it again.
 *
 * @summary the comment box after Cancel
 */
export const Cancel = meta.story({
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const textbox = canvas.getByRole('textbox', { name: 'Add a comment' })
    const box = textbox.parentElement!
    const expectClosed = async () => {
      await waitFor(() => expect(boxOf(box).height).toBe(42))
      await expect(canvas.queryByRole('button', { name: 'Cancel' })).toBeNull()
      await expect(textbox).toHaveValue('')
      await expect(textbox).not.toHaveFocus()
    }
    for (const text of ['', 'Draft']) {
      await realClick(textbox)
      if (text) await userEvent.type(textbox, text)
      await realClick(canvas.getByRole('button', { name: 'Cancel' }))
      await expectClosed()

      await realClick(textbox)
      await expect(textbox).toHaveFocus()
      if (text) await userEvent.type(textbox, text)
      // Safari's Tab reaches buttons only with Option held.
      const webkit = !navigator.userAgent.includes('Chrome')
      if (await pressKeys(webkit ? '{Alt>}{Tab}{/Alt}' : '{Tab}')) {
        await expect(canvas.getByRole('button', { name: 'Cancel' })).toHaveFocus()
        await pressKey('Enter')
        await expectClosed()
        await expect(textbox.closest('form')).toHaveFocus()
      }
    }

    // Closed, not stuck: a click opens it again.
    await realClick(textbox)
    await expect(textbox).toHaveFocus()
    await expect(canvas.getByRole('button', { name: 'Cancel' })).toBeVisible()
  },
})

/**
 * An error under the box, read out at once, in the danger color.
 *
 * @summary the comment box with an error
 */
export const Error = meta.story({
  args: { error: 'Add some text before posting' },
  play: async ({ canvas }) => {
    const alert = canvas.getByRole('alert')
    await expect(alert).toHaveTextContent('Add some text before posting')
    await expect(getComputedStyle(alert).color).toBe(byTheme(...DANGER))
  },
})

/**
 * A box that can't be used, such as in a locked thread: the field and both buttons are disabled.
 *
 * @summary the comment box disabled
 */
export const Disabled = meta.story({
  args: { disabled: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('textbox', { name: 'Add a comment' })).toBeDisabled()
    await expect(canvas.getByRole('button', { hidden: true, name: 'Cancel' })).toBeDisabled()
    await expect(canvas.getByRole('button', { hidden: true, name: 'Comment' })).toBeDisabled()
  },
})

/**
 * Editing a comment, above the same box while the edit saves. The first starts open with the
 * text, the shortcut hint sits at the left of the button row (not on touch screens), and Cancel
 * puts the text back. In the second the button says "Saving…" and is marked busy, and the text
 * can't change.
 *
 * @summary the comment box editing a comment and saving the edit
 */
export const Editing = meta.story({
  name: 'Editing and saving',
  args: {
    defaultValue: 'I moved it to the north window.',
    hint: '⌘/Ctrl+Enter to save',
    label: 'Edit comment',
    submitLabel: 'Save edit',
  },
  render: (args) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div data-case="editing">
        <CommentBox {...args} />
      </div>
      <div data-case="saving">
        <CommentBox {...args} busy hint={undefined} id="comment-box-saving" submitLabel="Saving…" />
      </div>
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const editing = within(caseOf(canvasElement, 'editing'))
    const textbox = editing.getByRole('textbox', { name: 'Edit comment' })
    await expect(textbox).toHaveValue('I moved it to the north window.')
    await expect(editing.getByRole('button', { name: 'Save edit' })).toBeVisible()
    const hint = editing.getByText('⌘/Ctrl+Enter to save')
    await expect(getComputedStyle(hint).display === 'none').toBe(
      matchMedia('(pointer: coarse)').matches,
    )
    await userEvent.type(textbox, ' It perked up.')
    await userEvent.click(editing.getByRole('button', { name: 'Cancel' }))
    await expect(textbox).toHaveValue('I moved it to the north window.')

    const saving = within(caseOf(canvasElement, 'saving'))
    await expect(saving.getByRole('textbox', { name: 'Edit comment' })).toHaveAttribute('readonly')
    await expect(saving.getByRole('button', { name: 'Saving…' })).toHaveAttribute(
      'aria-busy',
      'true',
    )
  },
})

/**
 * Pressing below an empty, focused box closes it, but what is below stays where it is until the
 * press ends, so the first click lands.
 *
 * @summary the first press below an empty box lands where it was aimed
 */
export const PressBelow = meta.story({
  name: 'Press below an empty box',
  tags: HIDDEN,
  render: (args) => (
    <>
      <CommentBox {...args} />
      <button type="button">Sort comments</button>
    </>
  ),
  play: async ({ canvas, userEvent }) => {
    const textbox = canvas.getByRole('textbox', { name: 'Add a comment' })
    const below = canvas.getByRole('button', { name: 'Sort comments' })
    await userEvent.click(textbox)
    const { top } = below.getBoundingClientRect()
    await userEvent.pointer({ keys: '[MouseLeft>]', target: below })
    await expect(textbox).not.toHaveFocus()
    await expect(below.getBoundingClientRect().top).toBe(top)
    await userEvent.pointer({ keys: '[/MouseLeft]', target: below })
    await waitFor(() => expect(below.getBoundingClientRect().top).toBeLessThan(top))
  },
})
