import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { LiveSkeleton } from '@/components/design/live/live-skeleton'
import { LiveUpdate } from '@/components/design/live/live-update'
import { boxOf, expectSteadyLook } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Molecules/Live skeleton',
  component: LiveSkeleton,
  parameters: { layout: 'fullscreen' },
  render: () => (
    <div style={{ maxWidth: 620 }}>
      <LiveSkeleton />
    </div>
  ),
})

/**
 * Four placeholder updates under a title bar, with one busy label for assistive technology.
 *
 * @summary the loading placeholder for a live thread
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const root = canvasElement.querySelector<HTMLElement>('[aria-busy="true"]')!
    await expect(root).toBeVisible()
    await expect(canvas.getByText('Loading live thread…')).toBeInTheDocument()
    const rows = canvasElement.querySelectorAll<HTMLElement>('[class*="row"]')
    await expect(rows).toHaveLength(4)
    await expect(rows[0]!.getAttribute('aria-hidden')).toBe('true')
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await expectSteadyLook(canvasElement, 'live-skeleton-default')
  },
})

/**
 * A placeholder row is within 8px of a real update that has two lines of text.
 *
 * @summary the placeholder's height next to a real update
 */
export const MatchesRealRow = meta.story({
  name: 'Matches a real row',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ maxWidth: 360 }}>
      <LiveSkeleton />
      <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        <LiveUpdate author="fernfan" authorHref="/user/fernfan" time="4 min. ago">
          <p>The vote count has just been certified for every district in the state.</p>
        </LiveUpdate>
      </ol>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector<HTMLElement>('[class*="row"]')!
    const real = canvasElement.querySelector<HTMLElement>('li')!
    await expect(Math.abs(boxOf(row).height - boxOf(real).height)).toBeLessThanOrEqual(8)
  },
})
