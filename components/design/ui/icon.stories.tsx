import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { IconGallery } from '@/components/design/story/icon-gallery'
import { boxOf } from '@/components/design/story/play'
import { Icon } from '@/components/design/ui/icon'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Foundations/Icon',
  component: Icon,
  args: { name: 'home', size: 24 },
  argTypes: { size: { control: { type: 'number', min: 12, max: 96 } } },
})

/**
 * The default icon: 24 pixels, drawn in the surrounding text color and hidden from screen
 * readers. Use it next to text that already says what it means.
 *
 * @summary a 24 pixel icon in the surrounding text color
 */
export const Default = meta.story({
  tags: HIDDEN,
  play: async ({ canvasElement }) => {
    const icon = canvasElement.querySelector('svg')!
    await expect(boxOf(icon)).toEqual({ width: 24, height: 24 })
    await expect(icon).toHaveAttribute('aria-hidden', 'true')
  },
})

/**
 * The 16 pixel size reddit.com uses inside post actions and vote arrows.
 *
 * @summary a 16 pixel icon
 */
export const Small = meta.story({
  tags: HIDDEN,
  args: { size: 16 },
  play: async ({ canvasElement }) => {
    await expect(boxOf(canvasElement.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
  },
})

/**
 * Pass `title` when the icon stands alone and no text next to it says what it does. It then
 * gets the `img` role and that name. A button with only an icon should name the button
 * instead.
 *
 * @summary an icon with its own accessible name
 */
export const Named = meta.story({
  tags: HIDDEN,
  args: { name: 'share', title: 'Share' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('img', { name: 'Share' })).toBeVisible()
  },
})

/**
 * The icon takes its color from `currentColor`, so set `color` on the parent.
 *
 * @summary an icon colored by its parent
 */
export const Colored = meta.story({
  args: { name: 'upvote-filled', size: 48 },
  decorators: [
    (Story) => (
      <div style={{ color: 'var(--upvote)' }}>
        <Story />
      </div>
    ),
  ],
})

/** Every icon at 48, 24 and 16 pixels, with its name and use. */
export const AllIcons = meta.story({
  name: 'All icons',
  tags: ['!manifest'],
  render: () => <IconGallery />,
})
