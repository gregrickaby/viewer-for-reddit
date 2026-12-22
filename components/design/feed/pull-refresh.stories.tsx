import { expect, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PullRefresh } from '@/components/design/feed/pull-refresh'
import { boxOf, byTheme } from '@/components/design/story/play'

/** The part of a story that shows one case. */
function caseOf(canvasElement: HTMLElement, name: string) {
  return canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
}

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
    ring: gap.querySelector('svg'),
    arc: gap.querySelectorAll('circle')[1],
  }
}

/**
 * The four states in one column. Pulling, part way down: the ring is as full as the pull is far.
 * Ready, past 64px: the ring closes, and the words change and turn bold. Refreshing: the gap
 * holds at 64px while the page loads, and the ring turns every 2 seconds, or stays still with
 * reduced motion. Updated: the new posts are in, with a check and one word for a second before
 * the gap closes.
 *
 * @summary the gap while pulling, ready, refreshing and updated
 */
export const Pulling = meta.story({
  name: 'All states',
  args: { state: 'pulling', height: 40 },
  render: (args) => (
    <>
      <div data-case="pulling">
        <PullRefresh {...args} />
      </div>
      <div data-case="ready">
        <PullRefresh height={64} state="ready" />
      </div>
      <div data-case="refreshing">
        <PullRefresh height={64} state="refreshing" />
      </div>
      <div data-case="updated">
        <PullRefresh height={64} state="updated" />
      </div>
    </>
  ),
  play: async ({ canvasElement }) => {
    const pulling = caseOf(canvasElement, 'pulling')
    {
      const { gap, ring, arc } = partsOf(pulling)
      await expect(boxOf(gap).height).toBe(40)
      await expect(gap).toHaveAttribute('aria-hidden', 'true')
      await expect(within(pulling).getByText('Pull to refresh')).toBeVisible()
      await expect(getComputedStyle(gap).color).toBe(byTheme(...TEXT_2))
      await expect(getComputedStyle(gap).fontSize).toBe('14px')
      await expect(getComputedStyle(gap).lineHeight).toBe('20px')
      await expect(getComputedStyle(ring!).width).toBe('24px')
      await expect(arc).toHaveAttribute('stroke-dasharray', '62.5 37.5')
      await expect(getComputedStyle(ring!).animationName).toBe('none')
    }

    const ready = caseOf(canvasElement, 'ready')
    {
      const { gap, arc } = partsOf(ready)
      await expect(boxOf(gap).height).toBe(64)
      await expect(within(ready).getByText('Let go to refresh')).toBeVisible()
      await expect(getComputedStyle(gap).color).toBe(byTheme(...TEXT_1))
      await expect(getComputedStyle(gap).fontWeight).toBe('600')
      await expect(getComputedStyle(arc!).stroke).toBe(byTheme(...TEXT_1))
      await expect(arc).toHaveAttribute('stroke-dasharray', '100 0')
    }

    const refreshing = caseOf(canvasElement, 'refreshing')
    {
      const { ring, arc } = partsOf(refreshing)
      await expect(within(refreshing).getByText('Refreshing…')).toBeVisible()
      await expect(arc).toHaveAttribute('stroke-dasharray', '25 75')
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      const style = getComputedStyle(ring!)
      await expect(style.animationName === 'none').toBe(still)
      if (!still) await expect(style.animationDuration).toBe('2s')
    }

    const updated = caseOf(canvasElement, 'updated')
    {
      const { gap } = partsOf(updated)
      await expect(within(updated).getByText('Updated')).toBeVisible()
      await expect(gap.querySelectorAll('svg')).toHaveLength(1)
      await expect(gap.querySelector('circle')).toBeNull()
      await expect(getComputedStyle(gap).color).toBe(byTheme(...TEXT_2))
    }
  },
})
