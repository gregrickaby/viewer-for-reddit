import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Breadcrumb } from '@/components/design/shell/breadcrumb'
import { byTheme } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Atoms/Breadcrumb',
  component: Breadcrumb,
  args: { href: '/home', children: 'Home' },
})

/**
 * An arrow and the name of the page it goes back to, in bold orange, above a list page's title.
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
    await expect(getComputedStyle(link).color).toBe(byTheme('rgb(255, 69, 0)', 'rgb(255, 69, 0)'))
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
