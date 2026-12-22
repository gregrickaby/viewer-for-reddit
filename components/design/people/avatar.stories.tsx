import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Avatar } from '@/components/design/people/avatar'
import { boxOf, byTheme, expectApprovedLook, expectTapArea } from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { sampleAvatar } from '@/components/design/story/sample-media'
import { StateTable } from '@/components/design/story/state-table'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Atoms/Avatar',
  component: Avatar,
  args: { size: 32 },
})

/**
 * What shows when a redditor or community has no picture: a person icon on a gray circle.
 *
 * @summary a gray circle with a person icon
 */
export const NoPicture = meta.story({
  name: 'No picture',
  tags: HIDDEN,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('img')).toBeNull()
    const avatar = canvasElement.querySelector('span')!
    await expect(boxOf(avatar)).toEqual({ width: 32, height: 32 })
    await expect(getComputedStyle(avatar).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
  },
})

/**
 * A real picture fills the circle. Give it `alt` text unless the name is written beside it.
 *
 * @summary a picture cropped to a circle
 */
export const WithPicture = meta.story({
  name: 'With a picture',
  args: { alt: 'PlantClinic', size: 48, src: sampleAvatar(1) },
  play: async ({ canvas }) => {
    const picture = canvas.getByRole('img', { name: 'PlantClinic' })
    await expect(picture).toBeVisible()
    await expect(boxOf(picture)).toEqual({ width: 48, height: 48 })
    const photo = picture as HTMLImageElement
    await waitFor(() => expect(photo.complete).toBe(true))
    await expect(photo.naturalWidth).toBeGreaterThan(0)
  },
})

/**
 * Pass `href` to make the avatar a link, such as to a profile.
 *
 * @summary an avatar that links to a profile
 */
export const AsLink = meta.story({
  name: 'As a link',
  tags: HIDDEN,
  args: { alt: 'Profile of greg', href: '/user/greg' },
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Profile of greg' })
    await expect(link).toHaveAttribute('href', '/user/greg')
    await expect(boxOf(link)).toEqual({ width: 32, height: 32 })
    await expectTapArea(link)
  },
})

/**
 * The smallest avatar, 24 pixels, as a link. Its tap area grows to 44 pixels on a touch screen
 * while the circle stays 24.
 *
 * @summary the smallest avatar as a link
 */
export const SmallLink = meta.story({
  name: 'As a link, 24',
  tags: HIDDEN,
  args: { alt: 'Profile of greg', href: '/user/greg', size: 24 },
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Profile of greg' })
    await expect(boxOf(link)).toEqual({ width: 24, height: 24 })
    await expectTapArea(link)
  },
})

/** The three sizes without a picture, in the three states. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { ...FORCED_STATES },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'avatar-all-states')
  },
  render: () => {
    const states = ['Normal', 'Pressed', 'Focused']
    return (
      <StateTable
        columns={states}
        note="Shown without a picture. A real picture fills the circle."
        rows={(
          [
            ['Feed, 24', 24],
            ['Comments, 32', 32],
            ['Profiles, 48', 48],
          ] as const
        ).map(([label, size]) => ({
          label,
          cells: states.map((state) => (
            <Avatar alt="greg" href="/user/greg" key={state} size={size} />
          )),
        }))}
        title="Avatar"
      />
    )
  },
})

/**
 * An NSFW account or community under the blur setting: the picture is blurred inside its circle.
 *
 * @summary a blurred picture
 */
export const Blurred = meta.story({
  args: { blurred: true, size: 48, src: sampleAvatar(1) },
  play: async ({ canvasElement }) => {
    const picture = canvasElement.querySelector('img')!
    await expect(getComputedStyle(picture).filter).toBe('blur(8px)')
    await expect(getComputedStyle(picture.parentElement!).overflow).toBe('hidden')
  },
})
