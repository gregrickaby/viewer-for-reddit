import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Breadcrumb } from '@/components/design/shell/breadcrumb'
import { byTheme, expectTapArea } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Atoms/Breadcrumb',
  component: Breadcrumb,
  args: { href: '/home', children: 'Home' },
})

/** How far apart two `rgb()` colors are, as WCAG counts contrast. */
function contrast(a: string, b: string): number {
  const luminance = (color: string) => {
    const [r = 0, g = 0, blue = 0] = color
      .match(/[\d.]+/g)!
      .slice(0, 3)
      .map((part) => {
        const value = Number(part) / 255
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
      })
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue
  }
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

/**
 * An arrow and the name of the page it goes back to, in bold gray, above a list page's title.
 *
 * @summary the line back to Home
 */
export const ToHome = meta.story({
  name: 'To Home',
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: '← Home' })
    await expect(link).toHaveAttribute('href', '/home')
    await expect(canvas.getByRole('navigation', { name: 'Breadcrumb' })).toContainElement(link)
    await expect(getComputedStyle(link).fontWeight).toBe('700')
    await expect(getComputedStyle(link).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    const page = getComputedStyle(document.body).backgroundColor
    await expect(page).toBe(byTheme('rgb(255, 255, 255)', 'rgb(14, 17, 19)'))
    await expect(contrast(getComputedStyle(link).color, page)).toBeGreaterThanOrEqual(4.5)
    // 24px tall with any pointer, and 44px on a touch screen.
    const { left, top, width, height } = link.getBoundingClientRect()
    for (const offset of [-11.5, 11.5]) {
      const hit = document.elementFromPoint(left + width / 2, top + height / 2 + offset)
      await expect(hit).toBe(link)
    }
    await expectTapArea(link)
  },
})

/**
 * The same line with a longer name, as a custom feed's editor has it.
 *
 * @summary the line back to Custom feeds
 */
export const ToCustomFeeds = meta.story({
  name: 'To Custom feeds',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { href: '/multis', children: 'Custom feeds' },
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: '← Custom feeds' })
    await expect(link).toHaveAttribute('href', '/multis')
  },
})
