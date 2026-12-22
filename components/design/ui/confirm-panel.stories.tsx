import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { menuIn, openMenu, sheetOf } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  pressKey,
} from '@/components/design/story/play'
import { Button } from '@/components/design/ui/button'
import { ConfirmPanel } from '@/components/design/ui/confirm-panel'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/Confirm panel',
  component: ConfirmPanel,
  parameters: { layout: 'fullscreen' },
  args: {
    id: 'confirm-story',
    title: 'Leave r/PugLife?',
    confirm: (
      <form action="/leave" method="post">
        <Button type="submit">Leave</Button>
      </form>
    ),
  },
  render: (args) => (
    <MenuStage>
      <Button popoverTarget={args.id} variant="outlined">
        Joined
      </Button>
      <ConfirmPanel {...args} />
    </MenuStage>
  ),
})

function closed(panel: HTMLElement) {
  return waitFor(() => expect(panel.matches(':popover-open')).toBe(false))
}

/** What every state shares: it names itself, sits on screen, and has Cancel and the confirm button. */
async function expectConfirmPanel(canvasElement: HTMLElement, title: string) {
  const { panel } = await openMenu(canvasElement)
  const sheet = sheetOf(panel)
  const rect = sheet.getBoundingClientRect()
  await expect(panel).toBeVisible()
  await expect(panel).toHaveAccessibleName(title)
  await expect(rect.left).toBeGreaterThanOrEqual(0)
  await expect(rect.top).toBeGreaterThanOrEqual(0)
  await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
  await expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight)
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  )
  const cancel = [...panel.querySelectorAll<HTMLElement>('button')].find(
    (button) => button.textContent === 'Cancel',
  )!
  await expect(cancel).toBeVisible()
  await expect(boxOf(cancel).height).toBeGreaterThanOrEqual(36)
  return { panel, sheet, cancel }
}

/**
 * Asks before the reader leaves a community. Under 768px it is a sheet on the bottom edge over a
 * dimmed page; from 768px a 480px panel in the middle of the screen. Cancel and the confirming
 * button sit at the end of the footer. Opening and Cancel work with no script.
 *
 * @summary leaving a community: Cancel or Leave
 */
export const LeaveCommunity = meta.story({
  name: 'Leave a community',
  play: async ({ canvas, canvasElement }) => {
    const { sheet } = await expectConfirmPanel(canvasElement, 'Leave r/PugLife?')
    await expect(canvas.getByRole('button', { name: 'Leave' })).toHaveAttribute('type', 'submit')
    await expect(sheet.querySelector('p')).toBeNull()
    await expectApprovedLook(canvasElement, 'confirm-panel-leave', {
      forcedStates: false,
      element: sheet,
    })
  },
})

/** The panel opens from its button, and Cancel and Escape close it with no script and put focus back. */
export const OpensAndCloses = LeaveCommunity.extend({
  name: 'Opens and closes',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvasElement }) => {
    const { panel, trigger } = menuIn(canvasElement)
    await expect(panel.matches(':popover-open')).toBe(false)

    // From the keyboard, so focus is on the button before it opens and is put back after.
    const open = async () => {
      trigger.focus()
      if (await pressKey('Enter')) {
        await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
      }
      return expectConfirmPanel(canvasElement, 'Leave r/PugLife?')
    }

    const { cancel } = await open()
    await expectTapArea(cancel)
    cancel.click()
    await closed(panel)
    await waitFor(() => expect(document.activeElement).toBe(trigger))

    await open()
    if (!(await pressKey('Escape'))) panel.hidePopover()
    await closed(panel)
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  },
})

/**
 * Deleting a custom feed adds a line of body text under the title.
 *
 * @summary deleting a custom feed, with its warning
 */
export const DeleteCustomFeed = meta.story({
  name: 'Delete a custom feed',
  tags: HIDDEN,
  args: {
    title: 'Delete Cute Dogs?',
    body: "This can't be undone.",
    confirm: (
      <form action="/delete" method="post">
        <Button type="submit">Delete</Button>
      </form>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const { panel, sheet } = await expectConfirmPanel(canvasElement, 'Delete Cute Dogs?')
    await expect(panel).toHaveAccessibleDescription("This can't be undone.")
    await expect(canvas.getByText("This can't be undone.")).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Delete' })).toBeVisible()
    await expectApprovedLook(canvasElement, 'confirm-panel-delete', {
      forcedStates: false,
      element: sheet,
    })
  },
})

/**
 * A name with no spaces in it wraps inside the panel and never widens the page.
 *
 * @summary a long name wraps inside the panel
 */
export const LongName = meta.story({
  name: 'Long name',
  tags: HIDDEN,
  args: {
    title: 'Delete my-favourite-pictures-of-very-good-dogs-and-their-owners-from-all-over?',
    body: 'Delete a_very_long_custom_feed_name_with_no_spaces_in_it_at_all_so_it_must_wrap_somewhere.',
  },
  play: async ({ canvas, canvasElement }) => {
    const { panel, sheet } = await expectConfirmPanel(
      canvasElement,
      'Delete my-favourite-pictures-of-very-good-dogs-and-their-owners-from-all-over?',
    )
    await expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth)
    await expect(canvas.getByRole('button', { name: 'Cancel' })).toBeVisible()
  },
})

/**
 * The confirming button's work is running: it fades, reads as busy and takes no second press,
 * and stays in the tab order. Cancel still closes the panel.
 *
 * @summary the confirm button pending
 */
export const Pending = meta.story({
  name: 'Pending',
  tags: HIDDEN,
  args: {
    confirm: (
      <form action="/leave" method="post">
        <Button aria-busy="true" aria-disabled="true" type="submit">
          Leaving…
        </Button>
      </form>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    await expectConfirmPanel(canvasElement, 'Leave r/PugLife?')
    const confirm = canvas.getByRole('button', { name: 'Leaving…' })
    await expect(confirm).toHaveAttribute('aria-busy', 'true')
    await expect(confirm).not.toBeDisabled()
    await expect(canvas.getByRole('button', { name: 'Cancel' })).toBeVisible()
  },
})

/**
 * Deleting a comment, while it is on its way: Delete fades and says so, and Cancel still closes.
 *
 * @summary deleting a comment, working
 */
export const Deleting = meta.story({
  name: 'Delete a comment, working',
  args: {
    title: 'Delete this comment?',
    body: "This can't be undone.",
    confirm: (
      <form action="/delete" method="post">
        <Button aria-busy="true" aria-disabled="true" type="submit">
          Deleting…
        </Button>
      </form>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const { sheet } = await expectConfirmPanel(canvasElement, 'Delete this comment?')
    const confirm = canvas.getByRole('button', { name: 'Deleting…' })
    await expect(getComputedStyle(confirm).opacity).toBe('0.6')
    await expectApprovedLook(canvasElement, 'confirm-panel-deleting', {
      forcedStates: false,
      element: sheet,
    })
  },
})

/**
 * The try failed: the reason, with an alert icon, sits between the text and the buttons and is
 * announced. The confirm button works again.
 *
 * @summary a failed delete, with the reason
 */
export const Failed = meta.story({
  name: 'Delete a comment, failed',
  args: {
    title: 'Delete this comment?',
    body: "This can't be undone.",
    error: "Couldn't reach the server. Try again.",
    confirm: (
      <form action="/delete" method="post">
        <Button type="submit">Delete</Button>
      </form>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const { sheet } = await expectConfirmPanel(canvasElement, 'Delete this comment?')
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      "Couldn't reach the server. Try again.",
    )
    await expect(getComputedStyle(canvas.getByRole('alert')).color).toBe(
      byTheme('rgb(188, 1, 23)', 'rgb(255, 79, 64)'),
    )
    await expectApprovedLook(canvasElement, 'confirm-panel-failed', {
      forcedStates: false,
      element: sheet,
    })
  },
})
