import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PullRefresh } from '@/components/design/feed/pull-refresh'
import { boxOf, byTheme } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Molecules/Pull to refresh',
  component: PullRefresh,
})

const TEXT_1 = ['rgb(24, 28, 31)', 'rgb(238, 241, 243)'] as const
const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const

/** The gap's parts, as the page draws them. */
function partsOf(canvasElement: HTMLElement) {
  const gap = canvasElement.querySelector<HTMLElement>('[data-pull-gap]')!
  return {
    gap,
    ring: gap.querySelector('svg')!,
    arc: gap.querySelectorAll('circle')[1],
  }
}

/**
 * Part way down: the ring is as full as the pull is far.
 *
 * @summary the finger is pulling
 */
export const Pulling = meta.story({
  args: { state: 'pulling', height: 40 },
  play: async ({ canvas, canvasElement }) => {
    const { gap, ring, arc } = partsOf(canvasElement)
    await expect(boxOf(gap).height).toBe(40)
    await expect(gap).toHaveAttribute('aria-hidden', 'true')
    await expect(canvas.getByText('Pull to refresh')).toBeVisible()
    await expect(getComputedStyle(gap).color).toBe(byTheme(...TEXT_2))
    await expect(getComputedStyle(gap).fontSize).toBe('14px')
    await expect(getComputedStyle(gap).lineHeight).toBe('20px')
    await expect(getComputedStyle(ring).width).toBe('24px')
    await expect(arc).toHaveAttribute('stroke-dasharray', '62.5 37.5')
    await expect(getComputedStyle(ring).animationName).toBe('none')
  },
})

/**
 * Past 64px: the ring closes, and the words change and turn bold.
 *
 * @summary let go now to refresh
 */
export const Ready = meta.story({
  args: { state: 'ready', height: 64 },
  play: async ({ canvas, canvasElement }) => {
    const { gap, arc } = partsOf(canvasElement)
    await expect(boxOf(gap).height).toBe(64)
    await expect(canvas.getByText('Let go to refresh')).toBeVisible()
    await expect(getComputedStyle(gap).color).toBe(byTheme(...TEXT_1))
    await expect(getComputedStyle(gap).fontWeight).toBe('600')
    await expect(getComputedStyle(arc!).stroke).toBe(byTheme(...TEXT_1))
    await expect(arc).toHaveAttribute('stroke-dasharray', '100 0')
  },
})

/**
 * The gap holds at 64px while the page loads, and the ring turns every 2 seconds. With reduced
 * motion it stays still.
 *
 * @summary the page is loading
 */
export const Refreshing = meta.story({
  args: { state: 'refreshing', height: 64 },
  play: async ({ canvas, canvasElement }) => {
    const { ring, arc } = partsOf(canvasElement)
    await expect(canvas.getByText('Refreshing…')).toBeVisible()
    await expect(arc).toHaveAttribute('stroke-dasharray', '25 75')
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const style = getComputedStyle(ring)
    await expect(style.animationName === 'none').toBe(still)
    if (!still) await expect(style.animationDuration).toBe('2s')
  },
})

/**
 * The new posts are in: a check and one word, for a second before the gap closes.
 *
 * @summary the refresh is done
 */
export const Updated = meta.story({
  args: { state: 'updated', height: 64 },
  play: async ({ canvas, canvasElement }) => {
    const { gap } = partsOf(canvasElement)
    await expect(canvas.getByText('Updated')).toBeVisible()
    await expect(gap.querySelectorAll('svg')).toHaveLength(1)
    await expect(gap.querySelector('circle')).toBeNull()
    await expect(getComputedStyle(gap).color).toBe(byTheme(...TEXT_2))
  },
})
