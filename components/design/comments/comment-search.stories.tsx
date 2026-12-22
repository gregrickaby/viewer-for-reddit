import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommentSearch } from '@/components/design/comments/comment-search'
import { boxOf, byTheme, expectTapArea, isCoarsePointer } from '@/components/design/story/play'

const PAGE = '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern'
const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const

const meta = preview.meta({
  title: 'Molecules/Comment search',
  component: CommentSearch,
  decorators: [
    (Story) => (
      <div style={{ display: 'flex' }}>
        <Story />
      </div>
    ),
  ],
  args: { action: `${PAGE}#comments`, clearHref: `${PAGE}?sort=top`, fields: { sort: 'top' } },
})

/**
 * Empty: a 40px pill, 180px wide, with a search icon and no X.
 *
 * @summary the empty comment search
 */
export const Empty = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const form = canvasElement.querySelector('form')!
    await expect(form.getAttribute('action')).toBe(`${PAGE}#comments`)
    await expect(form.method).toBe('get')
    await expect(boxOf(form).height).toBe(40)
    await expect(boxOf(form).width).toBe(180)
    const field = canvas.getByRole('searchbox', { name: 'Search comments' })
    await expect(field).toHaveAttribute('name', 'q')
    await expect(getComputedStyle(field).fontSize).toBe(isCoarsePointer() ? '16px' : '14px')
    await expect(getComputedStyle(form).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
    await expect(canvasElement.querySelector('input[name="sort"]')).toHaveValue('top')
    await expect(canvas.queryByRole('button', { name: 'Clear search' })).toBeNull()
    await expect(canvas.queryByRole('link', { name: 'Clear search' })).toBeNull()
  },
})

/**
 * Text not yet searched: the X is a button that empties the field and keeps focus in it.
 *
 * @summary typing in the comment search
 */
export const Typing = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole('searchbox', { name: 'Search comments' })
    await userEvent.type(field, 'rootbound')
    const clear = canvas.getByRole('button', { name: 'Clear search' })
    await expectTapArea(clear)
    await userEvent.click(clear)
    await expect(field).toHaveValue('')
    await expect(field).toHaveFocus()
    await expect(canvas.queryByRole('button', { name: 'Clear search' })).toBeNull()
  },
})

/**
 * A search that is on: the text in the field, and an X that links back to all comments. What the
 * search found is read out to screen readers.
 *
 * @summary the comment search with a query
 */
export const WithQuery = meta.story({
  name: 'With a query',
  args: { status: '2 comments match "rootbound".', value: 'rootbound' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search comments' })).toHaveValue(
      'rootbound',
    )
    const clear = canvas.getByRole('link', { name: 'Clear search' })
    await expect(clear).toHaveAttribute('href', `${PAGE}?sort=top`)
    await expectTapArea(clear)
    await expect(canvas.getByRole('status')).toHaveTextContent('2 comments match "rootbound".')
  },
})
