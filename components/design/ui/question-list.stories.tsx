import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { boxOf } from '@/components/design/story/play'
import { inPublicFont } from '@/components/design/story/public-frame'
import { QuestionList } from '@/components/design/ui/question-list'

const meta = preview.meta({
  title: 'Molecules/Question list',
  decorators: [inPublicFont],
  component: QuestionList,
  args: {
    items: [
      { question: 'Is it free?', answer: 'Yes, and it has no ads.' },
      { question: 'Does it work on my phone?', answer: 'Yes, and on tablets and desktops too.' },
    ],
  },
})

/**
 * The first question opens by default.
 *
 * @summary two questions with the first open
 */
export const Default = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Yes, and it has no ads.')).toBeVisible()
    await expect(canvas.getByText(/tablets and desktops/)).not.toBeVisible()
    await expect(boxOf(canvas.getByText('Is it free?')).height).toBeGreaterThanOrEqual(44)
    const row = canvas.getByText('Is it free?').closest('details')!
    await expect(getComputedStyle(row).borderBottomWidth).toBe('1px')
  },
})

/**
 * Pressing a closed question opens it and leaves the others as they were.
 *
 * @summary two questions, both opened
 */
export const BothOpen = meta.story({
  name: 'Both open',
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText('Does it work on my phone?'))
    await expect(canvas.getByText(/tablets and desktops/)).toBeVisible()
    await expect(canvas.getByText('Yes, and it has no ads.')).toBeVisible()
  },
})
