import { expect, fn, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { SummaryButton, SummaryPanel } from '@/components/design/comments/thread-summary'
import { boxOf, expectTapArea } from '@/components/design/story/play'

const summarize = fn()
const POINTS = [
  'Most people blame packed roots and suggest a pot one size up.',
  'Several say dry air from a heater browns the tips.',
]

/** The part of a story that shows one case. */
function caseOf(canvasElement: HTMLElement, name: string) {
  return canvasElement.querySelector<HTMLElement>(`[data-case="${name}"]`)!
}

const meta = preview.meta({
  title: 'Molecules/Thread summary',
  component: SummaryPanel,
  args: { headingId: 'summary', onClose: fn(), points: [] as string[] },
  render: (args) => (
    <div style={{ maxWidth: 620, padding: 16 }}>
      <SummaryPanel {...args} />
    </div>
  ),
})

function InButtonColumn({ firstTime }: { firstTime: boolean }) {
  return (
    <div data-case={firstTime ? 'first-time' : 'start'} style={{ maxWidth: 620, padding: 16 }}>
      <SummaryButton firstTime={firstTime} onClick={summarize} />
    </div>
  )
}

/**
 * The gray 32px button, with no icon. Under it, the same button on a device without the model,
 * with a note that the first summary downloads it.
 *
 * @summary the Summarize button, with and without the model here
 */
export const Start = meta.story({
  render: () => (
    <>
      <InButtonColumn firstTime={false} />
      <InButtonColumn firstTime />
    </>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const start = within(caseOf(canvasElement, 'start'))
    const button = start.getByRole('button', { name: 'Summarize' })
    await expect(boxOf(button).height).toBe(32)
    await expectTapArea(button)
    summarize.mockClear()
    await userEvent.click(button)
    await expect(summarize).toHaveBeenCalledTimes(1)
    await expect(start.queryByText(/downloads a model/)).toBeNull()

    const firstTime = within(caseOf(canvasElement, 'first-time'))
    await expect(
      firstTime.getByText('The first summary downloads a model to this device.'),
    ).toBeVisible()
  },
})

/**
 * The model on its way: a 4px bar with the share that has arrived.
 *
 * @summary the panel while the model downloads
 */
export const Downloading = meta.story({
  args: { busy: true, download: 0.42 },
  play: async ({ canvas }) => {
    const bar = canvas.getByRole('progressbar', { name: 'Summary model download' })
    await expect(bar).toHaveValue(0.42)
    await expect(boxOf(bar).height).toBe(4)
    await expect(canvas.getByRole('status')).toHaveTextContent('Downloading the summary model 42%')
    await expect(canvas.queryByText('Summarizing…')).toBeNull()
  },
})

/**
 * Working: no points yet.
 *
 * @summary the panel while it summarizes
 */
export const Working = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { busy: true, coverage: 'Covers all 12 comments on this page.' },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Summarizing…')).toBeVisible()
    await expect(canvas.getByRole('heading', { name: 'Summary' })).toBeVisible()
  },
})

/**
 * The points as a plain list, what they cover, and a 32px close button.
 *
 * @summary the panel with a summary
 */
export const Result = meta.story({
  args: {
    coverage: 'Covers 64 of 128 comments on this page, top-level and highest-scored first.',
    points: POINTS,
  },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getAllByRole('listitem')).toHaveLength(2)
    const close = canvas.getByRole('button', { name: 'Close summary' })
    await expect(boxOf(close).height).toBe(32)
    await expectTapArea(close)
    await userEvent.click(close)
    await expect(args.onClose).toHaveBeenCalled()
  },
})
