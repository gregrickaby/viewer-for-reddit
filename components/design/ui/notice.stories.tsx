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
 * The gray box: 56px high, a hairline border, 15px of padding, gray text. First with text alone,
 * then with a 24px icon in the primary text color, 16px from the words.
 *
 * @summary a notice with only text, and one with an icon
 */
export const WithIcon = meta.story({
  name: 'Default',
  args: {
    children: (
      <>
        <Icon name="trash" size={24} />
        Post deleted
      </>
    ),
  },
  render: (args) => (
    <div style={{ display: 'grid', gap: 12 }}>
      <Notice>Nothing to show here.</Notice>
      <Notice {...args} />
    </div>
  ),
  play: async ({ canvas }) => {
    const plain = canvas.getByText('Nothing to show here.')
    const style = getComputedStyle(plain)
    await expect(boxOf(plain).height).toBe(56)
    await expect(style.color).toBe(byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'))
    await expect(style.borderTopWidth).toBe('1px')
    await expect(style.paddingLeft).toBe('15px')
    await expect(style.fontSize).toBe('14px')
    await expect(plain.querySelector('svg')).toBeNull()

    const notice = canvas.getByText('Post deleted')
    await expect(boxOf(notice).height).toBe(56)
    await expect(getComputedStyle(notice).columnGap).toBe('16px')
    const icon = notice.querySelector('svg')!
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
