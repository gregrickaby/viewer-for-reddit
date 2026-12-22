import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CreateLink } from '@/components/design/shell/create-link'
import { expectTapArea, isCoarsePointer } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Atoms/Create link',
  component: CreateLink,
  args: { href: '/submit' },
})

/**
 * A plus in a square and "Create", which hides under 768px.
 *
 * @summary the header's Create link
 */
export const Default = meta.story({
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Create post' })
    await expect(link).toHaveAttribute('href', '/submit')
    await expect(getComputedStyle(link).textDecorationLine).toBe('none')
    if (isCoarsePointer()) await expectTapArea(link)
  },
})
