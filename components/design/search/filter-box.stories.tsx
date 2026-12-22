import { useState } from 'react'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { FilterBox } from '@/components/design/search/filter-box'
import { boxOf, byTheme, expectApprovedLook, expectTapArea } from '@/components/design/story/play'

const TEXT_2 = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const

const meta = preview.meta({
  title: 'Molecules/Filter box',
  component: FilterBox,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div style={{ inlineSize: 732, maxInlineSize: '100%' }}>
        <Story />
      </div>
    ),
  ],
  args: {
    action: '/subreddits',
    clearHref: '/subreddits?tab=communities',
    fields: { tab: 'communities' },
    label: 'Filter your communities',
    placeholder: 'Filter your communities',
  },
})

function boxFor(canvasElement: HTMLElement) {
  return canvasElement.querySelector('input:not([type="hidden"])')!.parentElement!
}

/** Empty: a bordered 8px box with the search icon, and no Clear link. */
export const Empty = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const box = boxFor(canvasElement)
    const height = boxOf(box).height
    await expect(height === 40 || height === 32).toBe(true)
    await expect(getComputedStyle(box).borderTopWidth).toBe('1px')
    await expect(getComputedStyle(box).borderTopColor).not.toBe('rgba(0, 0, 0, 0)')
    await expect(getComputedStyle(box).borderRadius).toBe('8px')
    const field = canvas.getByRole('searchbox', { name: 'Filter your communities' })
    await expect(field).toHaveAttribute('placeholder', 'Filter your communities')
    await expect(getComputedStyle(field).fontSize).toBe('14px')
    await expect(getComputedStyle(field).color).toBe(byTheme(TEXT_2[0], TEXT_2[1]))
    await expect(canvasElement.querySelector('search')).not.toBeNull()
    const form = canvasElement.querySelector('form')!
    await expect(form).toHaveAttribute('method', 'get')
    await expect(form).toHaveAttribute('action', '/subreddits')
    await expect(canvasElement.querySelector('input[type="hidden"][name="tab"]')).toHaveValue(
      'communities',
    )
    await expect(field).toHaveAttribute('name', 'q')
    await expect(canvas.queryByRole('link', { name: 'Clear filter' })).toBeNull()
    await expectApprovedLook(canvasElement, 'filter-box-empty', { forcedStates: false })
  },
})

/** With a value: the field shows it and a Clear filter link appears at the right. */
export const WithValue = meta.story({
  name: 'With a value',
  args: { value: 'plants' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('searchbox')).toHaveValue('plants')
    const clear = canvas.getByRole('link', { name: 'Clear filter' })
    await expect(clear).toHaveAttribute('href', '/subreddits?tab=communities')
    const box = boxFor(canvasElement).getBoundingClientRect()
    await expect(box.right - clear.getBoundingClientRect().right).toBeLessThanOrEqual(12)
    await expectTapArea(clear)
    await expectApprovedLook(canvasElement, 'filter-box-with-value', { forcedStates: false })
  },
})

/** A long value stays inside the box and leaves the Clear link in view. */
export const LongValue = meta.story({
  name: 'Long value',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { value: 'a filter that is much longer than the box can show at once, so it scrolls' },
  decorators: [
    (Story) => (
      <div style={{ inlineSize: 320, maxInlineSize: '100%' }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, canvasElement }) => {
    const box = boxFor(canvasElement)
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth)
    await expect(canvas.getByRole('link', { name: 'Clear filter' })).toBeVisible()
    await expectApprovedLook(canvasElement, 'filter-box-long-value', { forcedStates: false })
  },
})

/** On a phone the box is 32px high and its tap area is still 44px. */
export const Phone = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { value: 'plants' },
  decorators: [
    (Story) => (
      <div style={{ inlineSize: 375, maxInlineSize: '100%' }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const box = boxFor(canvasElement)
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth)
    if (matchMedia('(width < 768px)').matches) await expect(boxOf(box).height).toBe(32)
    await expectTapArea(box)
    await expectApprovedLook(canvasElement, 'filter-box-phone', { forcedStates: false })
  },
})

function Live() {
  const [value, setValue] = useState('')
  return (
    <FilterBox
      label="Filter your communities"
      onValueChange={setValue}
      placeholder="Filter"
      value={value}
    />
  )
}

/** Filtering in the browser: Clear empties the field and keeps the cursor in it. */
export const ClearInPlace = meta.story({
  name: 'Clear in the browser',
  tags: ['!dev', '!autodocs', '!manifest'],
  render: () => <Live />,
  play: async ({ canvas, userEvent }) => {
    const field = canvas.getByRole('searchbox')
    await userEvent.type(field, 'plants')
    await userEvent.click(canvas.getByRole('button', { name: 'Clear filter' }))
    await expect(field).toHaveValue('')
    await expect(field).toHaveFocus()
    await expect(canvas.queryByRole('button', { name: 'Clear filter' })).toBeNull()
  },
})
