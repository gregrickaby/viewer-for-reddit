import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import { Button } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'

const meta = preview.meta({
  title: 'Molecules/Empty state',
  component: EmptyState,
})

/**
 * An empty feed: a centered 24px heading, one quiet line 8px below, and no action.
 *
 * @summary an empty feed message
 */
export const EmptyFeed = meta.story({
  args: {
    title: 'Nothing here yet',
    children: 'There are no posts to show for this sort.',
  },
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>('[class*="root"]')!
    const rootStyle = getComputedStyle(root)
    await expect(rootStyle.paddingTop).toBe('32px')
    await expect(rootStyle.paddingBottom).toBe('32px')
    await expect(rootStyle.paddingLeft).toBe('16px')
    await expect(rootStyle.paddingRight).toBe('16px')
    await expect(rootStyle.textAlign).toBe('center')
    await expect(root).not.toHaveAttribute('role')

    const heading = canvas.getByRole('heading', { level: 2, name: 'Nothing here yet' })
    const headingStyle = getComputedStyle(heading)
    await expect(headingStyle.fontWeight).toBe('700')
    await expect(headingStyle.fontSize).toBe('24px')
    await expect(headingStyle.lineHeight).toBe('28px')
    await expect(headingStyle.color).toBe(byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'))
    await expect(headingStyle.textWrap).toBe('balance')

    const body = canvas.getByText('There are no posts to show for this sort.')
    const bodyStyle = getComputedStyle(body)
    await expect(bodyStyle.fontSize).toBe('16px')
    await expect(bodyStyle.lineHeight).toBe('22px')
    await expect(bodyStyle.color).toBe(byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'))
    await expect(bodyStyle.marginTop).toBe('8px')
    await expect(canvas.queryByRole('button')).toBeNull()
    await expect(canvas.queryByRole('alert')).toBeNull()
    await expectApprovedLook(canvasElement, 'empty-state-empty', { forcedStates: false })
  },
})

const retry = fn()

/**
 * A failed section: the same centered message, its title and text an alert, with a primary "Try again" button
 * 16px below the text. The button calls its handler.
 *
 * @summary a failed section message
 */
export const CouldntLoad = meta.story({
  name: "Couldn't load",
  args: {
    title: "Couldn't load your home feed",
    children: 'Reddit may be busy or rate-limiting us.',
    alert: true,
  },
  render: (args) => (
    <EmptyState
      {...args}
      action={
        <Button onClick={() => retry()} size="sm">
          Try again
        </Button>
      }
    />
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const alert = canvas.getByRole('alert')
    await expect(alert.textContent).toContain("Couldn't load your home feed")
    await expect(alert.textContent).toContain('Reddit may be busy or rate-limiting us.')
    await expect(alert.textContent).not.toContain('Try again')
    await expect(
      canvas.getByRole('heading', { level: 2, name: "Couldn't load your home feed" }),
    ).toBeVisible()

    const button = canvas.getByRole('button', { name: 'Try again' })
    await expect(alert.contains(button)).toBe(false)
    await expect(button.className).toContain('primary')
    await expect(boxOf(button).height).toBe(32)
    await expect(getComputedStyle(button.parentElement!).marginTop).toBe('16px')
    await expectApprovedLook(canvasElement, 'empty-state-error', { forcedStates: false })
    retry.mockClear()
    await userEvent.click(button)
    await expect(retry).toHaveBeenCalledTimes(1)
  },
})

/**
 * Text that keeps changing, such as a countdown: only the title is an alert, and the digits
 * keep one width.
 *
 * @summary a failure whose text counts down
 */
export const ChangingText = meta.story({
  name: 'Changing text',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    title: 'Reddit is asking us to slow down',
    children: 'Try again in 90 seconds.',
    alert: 'title',
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('alert').textContent).toBe('Reddit is asking us to slow down')
    const body = canvas.getByText('Try again in 90 seconds.')
    await expect(getComputedStyle(body).fontVariantNumeric).toBe('tabular-nums')
    await expect(getComputedStyle(body).marginTop).toBe('8px')
  },
})

/**
 * Long unbroken words wrap at 375px wide instead of pushing the column sideways.
 *
 * @summary a long word wrapping at 375px
 */
export const LongText = meta.story({
  name: 'Long text',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    title: 'SupercalifragilisticexpialidociousSupercalifragilisticexpialidocious',
    children:
      'PneumonoultramicroscopicsilicovolcanoconiosisPneumonoultramicroscopicsilicovolcanoconiosis',
  },
  render: (args) => (
    <div style={{ maxWidth: 375 }}>
      <EmptyState {...args} />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>('[class*="root"]')!
    await expect(root.getBoundingClientRect().width).toBeLessThanOrEqual(375)
    await expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    const heading = canvas.getByRole('heading')
    const body = canvas.getByText(/Pneumonoultramicroscopic/)
    await expect(getComputedStyle(heading).overflowWrap).toBe('anywhere')
    await expect(getComputedStyle(body).overflowWrap).toBe('anywhere')
    await expectApprovedLook(canvasElement, 'empty-state-long-text', { forcedStates: false })
  },
})
