import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentSearch } from '@/components/design/comments/comment-search'
import { CommentSortRow } from '@/components/design/comments/comment-sort-row'
import { SummaryButton, SummaryPanel } from '@/components/design/comments/thread-summary'
import { boxOf } from '@/components/design/story/play'
import { SortMenu, type SortOption } from '@/components/design/ui/dropdown-menu'

const PAGE = '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern'

type CommentSort = 'confidence' | 'top' | 'new' | 'controversial' | 'old' | 'qa'

const COMMENT_SORTS: SortOption<CommentSort>[] = [
  { value: 'confidence', label: 'Best', icon: 'best', href: `${PAGE}?sort=confidence` },
  { value: 'top', label: 'Top', icon: 'top', href: `${PAGE}?sort=top` },
  { value: 'new', label: 'New', icon: 'new', href: `${PAGE}?sort=new` },
  {
    value: 'controversial',
    label: 'Controversial',
    icon: 'controversial',
    href: `${PAGE}?sort=controversial`,
  },
  { value: 'old', label: 'Old', icon: 'archive', href: `${PAGE}?sort=old` },
  { value: 'qa', label: 'Q&A', icon: 'author', href: `${PAGE}?sort=qa` },
]

function rectOf(element: Element) {
  return element.getBoundingClientRect()
}

const meta = preview.meta({
  title: 'Molecules/Comment sort row',
  component: CommentSortRow,
  args: {
    children: <SortMenu current="top" id="comment-sort-row" options={COMMENT_SORTS} />,
  },
})

/**
 * The comment sort in its row: 40px tall at least, the menu centered, 12px above and 16px
 * below. The button is named `Sort by Top`.
 *
 * @summary the comment sort in its row
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('button', { name: 'Sort by Top' })).toBeVisible()
    const row = canvasElement.firstElementChild as HTMLElement
    await expect(boxOf(row).height).toBe(40)
    await expect(getComputedStyle(row).marginBlockStart).toBe('12px')
    await expect(getComputedStyle(row).marginBlockEnd).toBe('16px')
    await expect(getComputedStyle(row).columnGap).toBe('8px')
  },
})

/**
 * The Summarize button at the far end of the sort's line, centered on it. On a device without the
 * model, the note about the download takes a line of its own under them.
 *
 * @summary the row with the Summarize button
 */
export const WithSummarize = meta.story({
  name: 'With Summarize',
  args: {
    children: (
      <>
        <SortMenu current="top" id="comment-sort-summarize" options={COMMENT_SORTS} />
        <SummaryButton firstTime onClick={fn()} />
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const row = canvasElement.firstElementChild as HTMLElement
    const sort = rectOf(canvas.getByRole('button', { name: 'Sort by Top' }))
    const summarize = rectOf(canvas.getByRole('button', { name: 'Summarize' }))
    await expect((summarize.top + summarize.bottom) / 2).toBeCloseTo(
      (sort.top + sort.bottom) / 2,
      0,
    )
    await expect(summarize.right).toBeCloseTo(rectOf(row).right, 0)
    const note = rectOf(canvas.getByText('The first summary downloads a model to this device.'))
    await expect(note.top).toBeGreaterThanOrEqual(summarize.bottom)
    await expect(note.width).toBeCloseTo(rectOf(row).width, 0)
  },
})

/**
 * The summary's panel takes the row's full width, under the sort.
 *
 * @summary the row with a summary open
 */
export const WithSummary = meta.story({
  name: 'With summary',
  args: {
    children: (
      <>
        <SortMenu current="top" id="comment-sort-summary" options={COMMENT_SORTS} />
        <SummaryPanel
          headingId="comment-sort-row-summary"
          onClose={fn()}
          points={['Most people blame packed roots and suggest a pot one size up.']}
        />
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const row = rectOf(canvasElement.firstElementChild as HTMLElement)
    const sort = rectOf(canvas.getByRole('button', { name: 'Sort by Top' }))
    const panel = rectOf(canvas.getByRole('region', { name: 'Summary' }))
    await expect(panel.top).toBeGreaterThanOrEqual(sort.bottom)
    await expect(panel.width).toBeCloseTo(row.width, 0)
  },
})

/**
 * The search field right of the sort, Summarize at the far end. Where the three don't fit, as on a
 * phone, Summarize takes the next line.
 *
 * @summary the row with the comment search
 */
export const WithSearch = meta.story({
  name: 'With search',
  args: {
    children: (
      <>
        <SortMenu current="top" id="comment-sort-search" options={COMMENT_SORTS} />
        <CommentSearch action={PAGE} clearHref={PAGE} />
        <SummaryButton onClick={fn()} />
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const row = rectOf(canvasElement.firstElementChild as HTMLElement)
    const sort = rectOf(canvas.getByRole('button', { name: 'Sort by Top' }))
    const search = rectOf(canvasElement.querySelector('form')!)
    const summarize = rectOf(canvas.getByRole('button', { name: 'Summarize' }))
    await expect((search.top + search.bottom) / 2).toBeCloseTo((sort.top + sort.bottom) / 2, 0)
    await expect(search.left - sort.right).toBeGreaterThanOrEqual(8)
    await expect(summarize.right).toBeCloseTo(row.right, 0)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
  },
})
