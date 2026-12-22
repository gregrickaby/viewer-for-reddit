import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { FeedMore } from '@/components/design/feed/feed-more'
import { boxOf, byTheme, expectSteadyLook } from '@/components/design/story/play'
import { Button } from '@/components/design/ui/button'

const meta = preview.meta({
  title: 'Molecules/Loading more',
  component: FeedMore,
})

/**
 * The 192px box with a 16px spinning ring and a hidden live message while more posts load.
 *
 * @summary the loading state under the feed
 */
export const Loading = meta.story({
  args: { state: 'loading' },
  play: async ({ canvas, canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[class*="box"]')!
    await expect(boxOf(box).height).toBe(192)
    const boxStyle = getComputedStyle(box)
    await expect(boxStyle.paddingTop).toBe('16px')
    await expect(boxStyle.paddingLeft).toBe('16px')
    await expect(boxStyle.justifyContent).toBe('center')
    await expect(boxStyle.alignItems).toBe('center')

    const status = canvas.getByRole('status')
    await expect(status.textContent).toBe('Loading more…')
    const message = canvas.getByText('Loading more…')
    await expect(message.className).toContain('visually-hidden')

    const spinner = status.querySelector('svg')!
    await expect(spinner).toHaveAttribute('aria-hidden', 'true')
    await expect(spinner).toHaveAttribute('viewBox', '0 0 40 40')
    // Its layout size: the ring spins, so a rotated box would measure larger.
    const size = getComputedStyle(spinner)
    await expect({ width: size.width, height: size.height }).toEqual({
      width: '16px',
      height: '16px',
    })
    const circles = [...spinner.querySelectorAll('circle')]
    await expect(circles).toHaveLength(2)
    for (const circle of circles) {
      await expect(circle).toHaveAttribute('r', '16')
      await expect(circle).toHaveAttribute('stroke-width', '8')
      await expect(circle).toHaveAttribute('fill', 'none')
    }
    await expect(circles[1]).toHaveAttribute('stroke-dasharray', '25 75')
    await expect(getComputedStyle(circles[1]!).stroke).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    const spin = getComputedStyle(spinner)
    await expect(spin.animationDuration).toMatch(/^(2|6)s$/)
    await expect(spin.animationIterationCount).toBe('infinite')

    const boxRect = box.getBoundingClientRect()
    const spinnerRect = spinner.getBoundingClientRect()
    await expect(
      Math.abs(boxRect.left + boxRect.width / 2 - (spinnerRect.left + spinnerRect.width / 2)),
    ).toBeLessThan(1)
    await expect(
      Math.abs(boxRect.top + boxRect.height / 2 - (spinnerRect.top + spinnerRect.height / 2)),
    ).toBeLessThan(1)
    await expectSteadyLook(canvasElement, 'feed-more-loading')
  },
})

const retry = fn()

/**
 * The error message in 14px bold text and a primary pill button 16px below it. The retry button
 * calls its handler.
 *
 * @summary the failed state under the feed
 */
export const CouldntLoad = meta.story({
  name: "Couldn't load",
  args: { state: 'error' },
  render: (args) => (
    <FeedMore
      {...args}
      action={
        <Button onClick={() => retry()} size="lg">
          Try again
        </Button>
      }
    />
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const box = canvasElement.querySelector<HTMLElement>('[class*="box"]')!
    await expect(boxOf(box).height).toBe(192)
    await expect(canvas.getByRole('status').textContent).toBe('')

    const alert = canvas.getByRole('alert')
    await expect(alert.textContent).toBe("Couldn't load more posts.")
    const alertStyle = getComputedStyle(alert)
    await expect(alertStyle.fontWeight).toBe('600')
    await expect(alertStyle.fontSize).toBe('14px')
    await expect(alertStyle.lineHeight).toBe('20px')
    await expect(alertStyle.color).toBe(byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'))

    const button = canvas.getByRole('button', { name: 'Try again' })
    await expect(button.className).toContain('primary')
    await expect(boxOf(button).height).toBe(48)
    await expect(getComputedStyle(button.parentElement!).marginTop).toBe('16px')
    await expectSteadyLook(canvasElement, 'feed-more-error')
    retry.mockClear()
    await userEvent.click(button)
    await expect(retry).toHaveBeenCalledTimes(1)
  },
})

/**
 * The reader's session ended while the feed loaded more: it says so where a failure shows,
 * with no button to try again.
 *
 * @summary the feed stopped by an ended session
 */
export const SignedOut = meta.story({
  name: 'Signed out',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { state: 'error', error: 'Reddit needs you to sign in again.' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('alert').textContent).toBe('Reddit needs you to sign in again.')
    await expect(canvas.queryByRole('button')).toBeNull()
  },
})

/**
 * A wait that counts down: the reason is announced once, the changing part isn't, and the
 * button is off but can take focus.
 *
 * @summary loading refused until a wait ends
 */
export const Waiting = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    state: 'error',
    error: 'Reddit is rate-limiting us.',
    detail: 'Try again in 90 seconds.',
  },
  render: (args) => (
    <FeedMore
      {...args}
      action={
        <Button aria-disabled data-waiting size="lg">
          Try again
        </Button>
      }
    />
  ),
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('alert').textContent).toBe('Reddit is rate-limiting us.')
    const line = canvas.getByRole('alert').parentElement!
    await expect(line.textContent).toBe('Reddit is rate-limiting us. Try again in 90 seconds.')
    await expect(getComputedStyle(line).fontVariantNumeric).toBe('tabular-nums')
    const button = canvas.getByRole('button', { name: 'Try again' })
    button.focus()
    await expect(button).toHaveFocus()
    await expect(getComputedStyle(button).cursor).toBe('not-allowed')
    await expect(getComputedStyle(button).color).toBe(
      byTheme('rgba(0, 0, 0, 0.247)', 'rgba(255, 255, 255, 0.247)'),
    )
  },
})

/**
 * One centered line of quiet text with 24px above and below and no 192px box.
 *
 * @summary the end of the feed
 */
export const End = meta.story({
  args: { state: 'end' },
  play: async ({ canvas, canvasElement }) => {
    const end = canvas.getByText("You've reached the end.")
    const style = getComputedStyle(end)
    await expect(style.fontSize).toBe('14px')
    await expect(style.lineHeight).toBe('20px')
    await expect(style.color).toBe(byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'))
    await expect(style.textAlign).toBe('center')
    await expect(style.paddingTop).toBe('24px')
    await expect(style.paddingBottom).toBe('24px')
    await expect(boxOf(end).height).toBe(68)
    await expect(canvas.queryByRole('status')).toBeNull()
    await expect(canvas.queryByRole('alert')).toBeNull()
    await expectSteadyLook(canvasElement, 'feed-more-end')
  },
})
