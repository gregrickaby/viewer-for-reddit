import Link from 'next/link'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Logo } from '@/components/brand/logo'
import { PublicHeader } from '@/components/design/shell/public-header'
import { boxOf, byTheme, expectTapArea } from '@/components/design/story/play'
import { inPublicFont } from '@/components/design/story/public-frame'
import { atLargeText, expectFitsPhone } from '@/components/design/story/screen-checks'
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
  decorators: [inPublicFont],
  component: PublicHeader,
  args: {
    brand: (
      <Link href="/">
        <Logo size={32} />
        Reddit Viewer
      </Link>
    ),
    links: links(),
    wideLinks,
  },
  parameters: { layout: 'fullscreen' },
})

/**
 * The site's mark and name and the page links, with a pale orange pill on the page a reader is
 * on. GitHub joins them from 32rem.
 *
 * @summary the header with About as the current page
 */
export const Default = meta.story({
  args: { links: links('about') },
  play: async ({ canvas }) => {
    const wide = matchMedia('(width >= 32rem)').matches
    await expect(canvas.getByRole('navigation', { name: 'Site' })).toBeVisible()
    await expect(canvas.queryByRole('link', { name: 'GitHub' }) !== null).toBe(wide)
    const banner = getComputedStyle(canvas.getByRole('banner'))
    await expect(banner.position).toBe('static')
    await expect(banner.borderBottomWidth).toBe('0px')
    const current = canvas.getByRole('link', { name: 'About' })
    await expectTapArea(current)
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(boxOf(current).height).toBe(40)
    await expect(getComputedStyle(current).backgroundColor).toBe(
      byTheme('rgb(255, 238, 228)', 'rgb(58, 26, 12)'),
    )
  },
})

/** @summary a phone with text at 200%, where the page links take a line of their own */
export const LargeText = meta.story({
  name: 'Large text',
  tags: ['!dev', '!autodocs', '!manifest'],
  beforeEach: atLargeText,
  play: async ({ canvasElement }) => {
    await expectFitsPhone(canvasElement)
  },
})
