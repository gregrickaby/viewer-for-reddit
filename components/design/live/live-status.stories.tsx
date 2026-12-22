import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { LiveStatus } from '@/components/design/live/live-status'
import { boxOf, byTheme, expectSteadyLook, expectTapArea } from '@/components/design/story/play'
import { Button } from '@/components/design/ui/button'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/Live status',
  component: LiveStatus,
  render: (args) => (
    <div style={{ maxWidth: 620, padding: 16 }}>
      <LiveStatus {...args} />
    </div>
  ),
})

const toggle = fn()

/**
 * A live thread being watched: a dot, "Live", and the viewer count after it. The words are a
 * polite status; the viewer count sits outside it, so a new count isn't read out.
 *
 * @summary a live thread with viewers
 */
export const Live = meta.story({
  args: { state: 'live', viewers: 1280 },
  play: async ({ canvas, canvasElement }) => {
    const status = canvas.getByRole('status')
    await expect(status.textContent).toBe('Live')
    await expect(status).toHaveAttribute('aria-live', 'polite')
    const viewers = canvas.getByText(/1\.3K viewers/)
    await expect(status.contains(viewers)).toBe(false)
    await expect(viewers.closest('[role="status"]')).toBeNull()
    await expect(getComputedStyle(viewers).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await expectSteadyLook(canvasElement, 'live-status-live')
  },
})

/**
 * One viewer reads "1 viewer".
 *
 * @summary a live thread with one viewer
 */
export const OneViewer = meta.story({
  name: 'One viewer',
  tags: HIDDEN,
  args: { state: 'live', viewers: 1 },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/1 viewer$/)).toBeVisible()
  },
})

/**
 * With no viewer count, only the word shows.
 *
 * @summary a live thread with no viewer count
 */
export const NoViewers = meta.story({
  name: 'No viewers',
  tags: HIDDEN,
  args: { state: 'live', viewers: null },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('status').textContent).toBe('Live')
    await expect(canvasElement.textContent).not.toContain('viewer')
  },
})

/**
 * The reader paused the updates: "Paused", with the Resume control passed as a slot at the end
 * of the line. It is a 32px button, 44px to tap on a phone.
 *
 * @summary updates paused by the reader
 */
export const Paused = meta.story({
  args: {
    state: 'paused',
    viewers: 12,
    action: (
      <Button onClick={() => toggle()} size="sm" variant="secondary">
        Resume
      </Button>
    ),
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const status = canvas.getByRole('status')
    await expect(status.textContent).toBe('Paused')
    const button = canvas.getByRole('button', { name: 'Resume' })
    await expect(status.contains(button)).toBe(false)
    await expectTapArea(button)
    toggle.mockClear()
    await userEvent.click(button)
    await expect(toggle).toHaveBeenCalledTimes(1)
    await expectSteadyLook(canvasElement, 'live-status-paused')
  },
})

/**
 * The thread ended: no dot and no viewer count, even when one is given.
 *
 * @summary a thread that has ended
 */
export const Ended = meta.story({
  args: { state: 'ended', viewers: 40 },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('status').textContent).toBe('This live thread has ended.')
    await expect(canvasElement.querySelector('[class*="dot"]')).toBeNull()
    await expect(canvasElement.textContent).not.toContain('viewer')
    await expectSteadyLook(canvasElement, 'live-status-ended')
  },
})

/**
 * Updates stopped after repeated failures: the line says so and how to start again.
 *
 * @summary Reddit can't be reached
 */
export const Unreachable = meta.story({
  name: "Can't reach Reddit",
  args: { state: 'unreachable', viewers: 12 },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('status').textContent).toBe(
      "Can't reach Reddit. Live updates stopped. Reload the page to start them again.",
    )
    await expect(canvasElement.textContent).not.toContain('viewer')
    await expectSteadyLook(canvasElement, 'live-status-unreachable')
  },
})

const show = fn()

/**
 * The approved secondary `Button` is the "Show N new updates" button: it appears when updates
 * arrived while the reader was scrolled away from the top.
 *
 * @summary the button that reveals new updates
 */
export const ShowNewUpdates = meta.story({
  name: 'Show new updates',
  args: { state: 'live', viewers: 12 },
  render: (args) => (
    <div style={{ maxWidth: 620, padding: 16, display: 'grid', gap: 12, justifyItems: 'center' }}>
      <LiveStatus {...args} />
      <Button onClick={() => show()} size="sm" variant="secondary">
        Show 3 new updates
      </Button>
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Show 3 new updates' })
    await expect(boxOf(button).height).toBe(32)
    await expectTapArea(button)
    show.mockClear()
    await userEvent.click(button)
    await expect(show).toHaveBeenCalledTimes(1)
    await expectSteadyLook(canvasElement, 'live-status-show-new-updates')
  },
})

/**
 * At 360px wide the line wraps instead of pushing the page sideways.
 *
 * @summary the line at 360px wide
 */
export const Narrow = meta.story({
  tags: HIDDEN,
  args: {
    state: 'unreachable',
    action: (
      <Button size="sm" variant="secondary">
        Resume
      </Button>
    ),
  },
  render: (args) => (
    <div style={{ width: 360 }}>
      <LiveStatus {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectSteadyLook(canvasElement, 'live-status-narrow')
  },
})

/**
 * A comment thread sorted by new, when Reddit can't be reached: its own words, no dot, and a
 * long sentence that wraps beside Pause.
 *
 * @summary a comment thread that can't reach Reddit
 */
export const ThreadUnreachable = meta.story({
  name: 'Thread unreachable',
  tags: HIDDEN,
  args: {
    state: 'unreachable',
    beside: true,
    words: { unreachable: "Couldn't reach Reddit. Pause and resume to try again." },
    action: (
      <Button size="sm" variant="secondary">
        Pause
      </Button>
    ),
  },
  render: (args) => (
    <div style={{ width: 320 }}>
      <LiveStatus {...args} />
    </div>
  ),
  play: async ({ canvas }) => {
    const status = canvas.getByRole('status')
    await expect(status.textContent).toBe("Couldn't reach Reddit. Pause and resume to try again.")
    const button = canvas.getByRole('button', { name: 'Pause' })
    await expect(button.getBoundingClientRect().top).toBeLessThan(
      status.getBoundingClientRect().bottom,
    )
  },
})
