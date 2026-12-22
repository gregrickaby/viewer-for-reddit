import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { boxOf, byTheme } from '@/components/design/story/play'
import { Icon } from '@/components/design/ui/icon'
import { Notice } from '@/components/design/ui/notice'

const meta = preview.meta({
  title: 'Molecules/Notice',
  component: Notice,
})

/**
 * The gray box with text alone: 56px high, a hairline border, 15px of padding, gray text.
 *
 * @summary a notice with only text
 */
export const TextOnly = meta.story({
  args: { children: 'Nothing to show here.' },
  play: async ({ canvas }) => {
    const notice = canvas.getByText('Nothing to show here.')
    const style = getComputedStyle(notice)
    await expect(boxOf(notice).height).toBe(56)
    await expect(style.color).toBe(byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'))
    await expect(style.borderTopWidth).toBe('1px')
    await expect(style.paddingLeft).toBe('15px')
    await expect(style.fontSize).toBe('14px')
    await expect(notice.querySelector('svg')).toBeNull()
  },
})

/**
 * An icon before the text: a 24px icon in the primary text color, 16px from the words.
 *
 * @summary a notice with an icon and text
 */
export const WithIcon = meta.story({
  args: {
    children: (
      <>
        <Icon name="trash" size={24} />
        Post deleted
      </>
    ),
  },
  play: async ({ canvas, canvasElement }) => {
    const notice = canvas.getByText('Post deleted')
    await expect(boxOf(notice).height).toBe(56)
    await expect(getComputedStyle(notice).columnGap).toBe('16px')
    const icon = canvasElement.querySelector('svg')!
    await expect(boxOf(icon)).toEqual({ width: 24, height: 24 })
    await expect(icon).toHaveAttribute('aria-hidden', 'true')
    await expect(getComputedStyle(icon).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
    )
    await expect(getComputedStyle(notice).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
  },
})
