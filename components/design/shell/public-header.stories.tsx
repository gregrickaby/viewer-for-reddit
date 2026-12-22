import Link from 'next/link'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PublicHeader } from '@/components/design/shell/public-header'
import { boxOf, byTheme, expectTapArea } from '@/components/design/story/play'
import { Icon } from '@/components/design/ui/icon'

const wideLinks = (
  <a href="https://github.com/gregrickaby/viewer-for-reddit">
    GitHub <Icon name="external" size={12} />
  </a>
)

function links(current?: 'about') {
  return (
    <>
      <Link aria-current={current ? 'page' : undefined} href="/about">
        About
      </Link>
      <Link href="/donate">Donate</Link>
    </>
  )
}

const meta = preview.meta({
  title: 'Organisms/Public header',
  component: PublicHeader,
  args: { brand: <Link href="/">Reddit Viewer</Link>, links: links(), wideLinks },
  parameters: { layout: 'fullscreen' },
})

/**
 * The site's name and the page links. GitHub joins them from 768px, where the bar also sticks to
 * the top.
 *
 * @summary the header with no current page
 */
export const Default = meta.story({
  play: async ({ canvas }) => {
    const wide = matchMedia('(width >= 768px)').matches
    await expect(canvas.getByRole('navigation', { name: 'Site' })).toBeVisible()
    await expect(canvas.queryByRole('link', { name: 'GitHub' }) !== null).toBe(wide)
    await expect(getComputedStyle(canvas.getByRole('banner')).position).toBe(
      wide ? 'sticky' : 'static',
    )
    await expectTapArea(canvas.getByRole('link', { name: 'About' }))
  },
})

/**
 * The page a reader is on has a filled pill.
 *
 * @summary the header with About as the current page
 */
export const CurrentPage = meta.story({
  name: 'Current page',
  args: { links: links('about') },
  play: async ({ canvas }) => {
    const current = canvas.getByRole('link', { name: 'About' })
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(boxOf(current).height).toBe(40)
    await expect(getComputedStyle(current).backgroundColor).toBe(
      byTheme('rgb(201, 215, 222)', 'rgb(61, 73, 78)'),
    )
  },
})
