import Link from 'next/link'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PublicFooter } from '@/components/design/shell/public-footer'
import { boxOf, expectTapArea } from '@/components/design/story/play'
import { inPublicFont } from '@/components/design/story/public-frame'

const meta = preview.meta({
  title: 'Organisms/Public footer',
  decorators: [inPublicFont],
  component: PublicFooter,
  args: {
    links: (
      <nav aria-label="About this site">
        <Link href="/about">About</Link>
        <Link href="/donate">Donate</Link>
      </nav>
    ),
    note: 'Reddit Viewer is an independent project, not affiliated with Reddit, Inc.',
  },
  parameters: { layout: 'fullscreen' },
})

/**
 * Links in a centered row over the disclaimer.
 *
 * @summary the footer with two links and a disclaimer
 */
export const Default = meta.story({
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'About' })
    await expect(boxOf(link).height).toBe(44)
    await expect(canvas.getByText(/independent project/)).toBeVisible()
    await expectTapArea(link)
  },
})
