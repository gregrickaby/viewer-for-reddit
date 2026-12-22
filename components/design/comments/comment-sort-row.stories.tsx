import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentSortRow } from '@/components/design/comments/comment-sort-row'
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
