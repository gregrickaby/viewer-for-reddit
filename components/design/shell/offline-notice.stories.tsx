import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { OfflineNotice } from '@/components/design/shell/offline-notice'
import { boxOf, expectSteadyLook, expectTapArea } from '@/components/design/story/play'
import { Button } from '@/components/design/ui/button'
import { EmptyState } from '@/components/design/ui/empty-state'

const meta = preview.meta({
  title: 'Molecules/Offline notice',
  component: OfflineNotice,
  parameters: { layout: 'fullscreen' },
})

/**
 * A slim bar that spans the width, with the text centered. It only displays: the page
 * decides when to show it and puts it in a live region.
 *
 * @summary the offline bar
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const bar = canvas.getByText("You're offline. Changes and new pages wait until you're back.")
    await expect(bar.textContent).toBe(
      "You're offline. Changes and new pages wait until you're back.",
    )
    await expect(getComputedStyle(bar).textAlign).toBe('center')
    await expect(boxOf(bar).height).toBeLessThanOrEqual(64)
    await expectSteadyLook(canvasElement, 'offline-notice-default')
  },
})

/**
 * At 360px wide the text wraps to a second line and nothing scrolls sideways.
 *
 * @summary the bar at 360px wide
 */
export const Narrow = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ width: 360 }}>
      <OfflineNotice />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText(/You're offline/)).toBeVisible()
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectSteadyLook(canvasElement, 'offline-notice-narrow')
  },
})

const retry = fn()

/**
 * The screen for a page that can't load offline is `EmptyState` with a "Try again" button
 * passed as its action. No new component.
 *
 * @summary the offline screen
 */
export const OfflineScreen = meta.story({
  name: 'Offline screen',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <EmptyState
      action={
        <Button onClick={() => retry()} size="sm">
          Try again
        </Button>
      }
      title="You're offline"
    >
      Check your connection, then try again.
    </EmptyState>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole('heading', { level: 2, name: "You're offline" })).toBeVisible()
    await expect(canvas.getByText('Check your connection, then try again.')).toBeVisible()
    const button = canvas.getByRole('button', { name: 'Try again' })
    await expectTapArea(button)
    retry.mockClear()
    await userEvent.click(button)
    await expect(retry).toHaveBeenCalledTimes(1)
    await expectSteadyLook(canvasElement, 'offline-notice-offline-screen')
  },
})
