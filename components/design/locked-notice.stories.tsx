import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { LockedNotice } from '@/components/design/locked-notice'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Components/Locked notice',
  component: LockedNotice,
})

/**
 * The notice a locked post shows on its page, under the post: a lock and the reason, in a
 * 56px box with a hairline border.
 *
 * @summary the locked post notice
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const notice = canvas.getByText('Locked post. New comments cannot be posted.')
    const style = getComputedStyle(notice)
    await expect(boxOf(notice).height).toBe(56)
    await expect(style.color).toBe(byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'))
    await expect(style.borderTopWidth).toBe('1px')
    await expect(style.columnGap).toBe('16px')
    await expect(style.paddingLeft).toBe('15px')
    const icon = canvasElement.querySelector('svg')!
    await expect(boxOf(icon)).toEqual({ width: 24, height: 24 })
    await expect(getComputedStyle(icon).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
    )
    await expectApprovedLook(canvasElement, 'locked-notice', { forcedStates: false })
  },
})
