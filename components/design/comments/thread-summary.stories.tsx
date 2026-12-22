import { expect, fn, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentSortRow } from '@/components/design/comments/comment-sort-row'
import { SummaryButton, SummaryPanel } from '@/components/design/comments/thread-summary'
import {
  boxOf,
  expectTapArea,
  hoverWithMouse,
  pressKey,
  withMoves,
} from '@/components/design/story/play'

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
      <CommentSortRow>
        <SummaryButton firstTime={firstTime} onClick={summarize} />
      </CommentSortRow>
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
 * The button's tooltip: it opens on hover after a delay and at once on keyboard focus, stays open
 * under the pointer, closes on Escape and on a press, and describes the button without renaming it.
 * It stays inside the screen at twice the text size.
 *
 * @summary the Summarize button's tooltip
 */
export const ButtonTooltip = meta.story({
  name: 'Button tooltip',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => (
    <div style={{ maxWidth: 620, padding: 16 }}>
      <SummaryButton onClick={summarize} />
    </div>
  ),
  play: withMoves(async ({ canvas, canvasElement, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Summarize' })
    const tip = canvasElement.querySelector<HTMLElement>('[role="tooltip"]')!
    const isShown = () => tip.matches(':popover-open')
    await expect(button).toHaveAccessibleName('Summarize')
    await expect(button).toHaveAccessibleDescription(
      "Uses your browser's built-in AI, like Google Chrome's. Comments stay on your device.",
    )
    const before = button.getBoundingClientRect().toJSON()

    await userEvent.tab()
    await expect(isShown()).toBe(true)
    await expect(button.getBoundingClientRect().toJSON()).toEqual(before)
    if (!(await pressKey('Escape'))) await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(isShown()).toBe(false))
    await expect(button).toHaveFocus()

    document.documentElement.style.fontSize = '200%'
    try {
      button.blur()
      await userEvent.tab()
      const box = tip.firstElementChild!.getBoundingClientRect()
      await expect(box.left).toBeGreaterThanOrEqual(8 - 0.5)
      await expect(box.right).toBeLessThanOrEqual(document.documentElement.clientWidth - 8 + 0.5)
    } finally {
      document.documentElement.style.fontSize = ''
      button.blur()
    }

    if (!(await hoverWithMouse(button))) return
    await expect(isShown()).toBe(false)
    await waitFor(() => expect(isShown()).toBe(true), { timeout: 3000 })
    await hoverWithMouse(tip)
    await new Promise((resolve) => setTimeout(resolve, 400))
    await expect(isShown()).toBe(true)
    summarize.mockClear()
    await userEvent.click(button)
    await expect(summarize).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(isShown()).toBe(false))
  }),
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
