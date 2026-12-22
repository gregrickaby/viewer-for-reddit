import type { ComponentType } from 'react'
import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostCard } from '@/components/design/post/post-card'
import { boxOf, byTheme, expectTapArea } from '@/components/design/story/play'
import columns from '@/components/design/story/post-card-column.module.css'
import {
  base,
  expectCardLook,
  inColumn,
  playCheck,
  text,
  type Canvas,
  type Check,
} from '@/components/design/story/post-card-kit'
import { sampleAvatar } from '@/components/design/story/sample-media'

const meta = preview.meta({
  title: 'Organisms/Post card author',
  component: PostCard,
  parameters: { layout: 'fullscreen' },
})

const withAuthor = {
  ...base,
  ...text,
  community: undefined,
  title: 'Anyone using the new compiler in production yet?',
  href: '/r/reactjs/comments/abc123/anyone_using_the_new_compiler',
}

const NAME_COLOR = ['rgb(24, 28, 31)', 'rgb(219, 228, 233)'] as const

/** The header holds the author where the community would be, and no community link. */
async function expectByline(canvas: Canvas, canvasElement: HTMLElement, name: string) {
  const header = canvasElement.querySelector('header')!
  // The name is the byline's last box; its parent holds the picture and the name.
  const label = canvas.getByText(`u/${name}`).parentElement!
  await expect(header.contains(label)).toBe(true)
  await expect(label.textContent).toBe(`u/${name}`)
  await expect(header.textContent).not.toContain('r/')
  await expect(boxOf(header).height).toBe(32)
  const picture = label.firstElementChild!
  await expect(boxOf(picture)).toEqual({ width: 24, height: 24 })
  await expect(getComputedStyle(picture).borderRadius).toBe('999px')
  const nameBox = label.lastElementChild!
  await expect(
    Math.round(nameBox.getBoundingClientRect().left - picture.getBoundingClientRect().right),
  ).toBe(6)
  const style = getComputedStyle(nameBox)
  await expect(style.fontWeight).toBe('600')
  await expect(style.fontSize).toBe('12px')
  await expect(style.lineHeight).toBe('16px')
  await expect(style.color).toBe(byTheme(...NAME_COLOR))
  // The same " • 3h" the community card has, after the name.
  const time = header.querySelector('time')!
  await expect(time.textContent).toBe('3 hr. ago')
  await expect(time.getBoundingClientRect().left).toBeGreaterThan(
    nameBox.getBoundingClientRect().right,
  )
  return label
}

const checkWithAvatar: Check = async ({ canvas, canvasElement }) => {
  const label = await expectByline(canvas, canvasElement, 'fernfan')
  await expect(label.tagName).toBe('A')
  await expect(canvas.getByRole('link', { name: 'u/fernfan' })).toHaveAttribute(
    'href',
    '/user/fernfan',
  )
  await expect(label.querySelector('img')).not.toBeNull()
  await expectTapArea(label as HTMLElement)
  await expectCardLook(canvasElement, 'post-card-author')
}

/**
 * On a community's own page the card names its author in place of the community: the author's
 * 24px round picture, then `u/name` in bold, linked to the profile. The time follows as on every
 * card. Pass `author` instead of `community`; the types allow only one.
 *
 * @summary a post card that names its author in place of the community
 */
export const WithAvatar = meta.story({
  name: 'With avatar',
  args: {
    ...withAuthor,
    author: { href: '/user/fernfan', name: 'fernfan', src: sampleAvatar(2) },
  },
  decorators: [inColumn],
  play: playCheck(checkWithAvatar),
})

const checkNoAvatar: Check = async ({ canvas, canvasElement }) => {
  const label = await expectByline(canvas, canvasElement, 'fernfan')
  await expect(label.querySelector('img')).toBeNull()
  await expect(boxOf(label.querySelector('svg')!).width).toBeGreaterThan(0)
  await expectCardLook(canvasElement, 'post-card-author-no-avatar')
}

/**
 * An author with no picture gets the Avatar's own person icon in the gray circle.
 *
 * @summary the byline of an author without a picture
 */
export const NoAvatar = meta.story({
  name: 'No avatar',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { ...withAuthor, author: { href: '/user/fernfan', name: 'fernfan' } },
  decorators: [inColumn],
  play: playCheck(checkNoAvatar),
})

const checkDeleted: Check = async ({ canvas, canvasElement }) => {
  const label = await expectByline(canvas, canvasElement, '[deleted]')
  await expect(label.tagName).toBe('SPAN')
  await expect(canvas.queryByRole('link', { name: /deleted/ })).toBeNull()
  await expectCardLook(canvasElement, 'post-card-author-deleted')
}

/**
 * A deleted account has no profile: with a `null` `href` the name is plain text, not a link.
 *
 * @summary the byline of a deleted author, which isn't a link
 */
export const Deleted = meta.story({
  args: { ...withAuthor, author: { href: null, name: '[deleted]' } },
  decorators: [inColumn],
  play: playCheck(checkDeleted),
})

function phone(Story: ComponentType) {
  return (
    <div className={columns.column}>
      <div className={columns.narrow}>
        <Story />
      </div>
    </div>
  )
}

const checkHoverCard: Check = async ({ canvas }) => {
  const link = canvas.getByRole('link', { name: 'u/fernfan' })
  await expect(link).toHaveAttribute('interestfor', 'user-card-fernfan')
}

/**
 * Pass the author's `interestFor` and the link opens the popover with that id on hover or
 * focus, as `interestfor` does. The live page uses it for the user's hover card. Only a linked
 * author has it: a deleted account is plain text.
 *
 * @summary the author link wired to a hover card popover
 */
export const HoverCard = meta.story({
  name: 'Hover card',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    ...withAuthor,
    author: { href: '/user/fernfan', name: 'fernfan', interestFor: 'user-card-fernfan' },
  },
  decorators: [inColumn],
  play: playCheck(checkHoverCard),
})

const checkLongName: Check = async ({ canvas, canvasElement }) => {
  const label = await expectByline(canvas, canvasElement, 'MossyOakFernGardener')
  await expect(canvasElement.querySelector('article')!.getBoundingClientRect().width).toBe(360)
  const header = canvasElement.querySelector('header')!
  const time = header.querySelector('time')!
  const pinned = canvas.getByRole('img', { name: 'Stickied post' })
  const locked = canvas.getByRole('img', { name: 'Locked post' })
  const more = canvas.getByRole('button', { name: 'More' })
  const boxes = [label, time, pinned, locked, more].map((el) => el.getBoundingClientRect())
  // Left to right, with no box over the next.
  for (let i = 1; i < boxes.length; i += 1) {
    await expect(boxes[i]!.left).toBeGreaterThanOrEqual(Math.floor(boxes[i - 1]!.right))
  }
  // The picture and the time keep their size; the card's padding holds at the left.
  await expect(boxOf(label.firstElementChild!)).toEqual({ width: 24, height: 24 })
  await expect(
    Math.round(
      boxes[0]!.left - canvasElement.querySelector('article')!.getBoundingClientRect().left,
    ),
  ).toBe(16)
  await expect(time.textContent).toBe('3 hr. ago')
}

/**
 * A 20 character name with the time and the pinned and locked icons at 360px. Nothing overlaps:
 * the name is cut with an ellipsis if it must, and the picture and the time stay whole.
 *
 * @summary a long author name beside the time and status icons on a phone
 */
export const LongName = meta.story({
  name: 'Long name',
  args: {
    ...withAuthor,
    author: { href: '/user/MossyOakFernGardener', name: 'MossyOakFernGardener' },
    locked: true,
    pinned: true,
  },
  decorators: [phone],
  play: playCheck(checkLongName),
})
