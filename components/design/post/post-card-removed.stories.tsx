import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostCard } from '@/components/design/post/post-card'
import { boxOf, byTheme } from '@/components/design/story/play'
import {
  type Canvas,
  QUESTION,
  expectCardLook,
  gap,
  isWide,
  mergedStory,
  recordClicks,
  text,
  type Case,
} from '@/components/design/story/post-card-kit'
import {
  sampleImage,
  sampleThumbnail,
  sampleThumbnailBlurred,
} from '@/components/design/story/sample-media'

const REMOVED_HREF = '/r/PugLife/comments/gone1/our_pug_learned_to_open_the_back_door'

/**
 * A removed or deleted post keeps its header, title, flair and action row. The notice is a 56px
 * gray box with a trash can in place of the content, 4px (8px) under the title, or 8px (14px) under a flair, and
 * 8px above the action row. A click on it opens the post, and nothing of the content is in the
 * page.
 */
async function expectNotice(
  canvas: Canvas,
  canvasElement: HTMLElement,
  text: string,
  flair: boolean,
) {
  const wide = isWide()
  const notice = canvas.getByText(text)
  const style = getComputedStyle(notice)
  const heading = canvasElement.querySelector('h2')!
  const above = flair ? canvasElement.querySelector('p[class*="flair"]')! : heading
  await expect(notice.tagName).toBe('P')
  await expect(notice.textContent).toBe(text)
  const icon = notice.querySelector('svg')!
  await expect(boxOf(icon)).toEqual({ width: 24, height: 24 })
  await expect(icon).toHaveAttribute('aria-hidden', 'true')
  await expect(getComputedStyle(icon).color).toBe(byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'))
  await expect(style.columnGap).toBe('16px')
  await expect(boxOf(notice)).toEqual({
    width: wide ? 588 : window.innerWidth - 32,
    height: 56,
  })
  await expect(style.color).toBe(byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'))
  await expect(style.borderTopWidth).toBe('1px')
  await expect(style.paddingLeft).toBe('15px')
  await expect(style.fontSize).toBe('14px')
  await expect(gap(above, notice)).toBe(flair ? (wide ? 14 : 8) : wide ? 8 : 4)
  await expect(gap(notice, canvasElement.querySelector('footer button')!)).toBe(8)
  await expect(
    canvasElement.querySelector('div[class*="media"], span[class*="coverFrame"]'),
  ).toBeNull()
  await expect(canvasElement.querySelector('details')).toBeNull()
  await expect(canvasElement.querySelector('p[class*="preview"]')).toBeNull()

  const reached = recordClicks(canvasElement)
  notice.scrollIntoView({ block: 'center' })
  const { height, left, top, width } = notice.getBoundingClientRect()
  const hit = document.elementFromPoint(left + width / 2, top + height / 2)!
  await expect(hit.closest('a')).toBe(heading.querySelector('a'))
  hit.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  await expect(reached.at(-1)).toBe(`link:${REMOVED_HREF}`)
}

const meta = preview.meta({
  title: 'Organisms/Post card/Removed',
  component: PostCard,
  parameters: { layout: 'fullscreen' },
})

const removedCases: Case[] = [
  {
    title: 'Deleted text',
    props: { ...text, href: REMOVED_HREF, removal: 'deleted' },
    check: async ({ canvas, canvasElement }) => {
      await expect(canvasElement.textContent).not.toContain('pressed the lever')
      await expectNotice(canvas, canvasElement, 'Post deleted', false)
      await expectCardLook(canvasElement, 'post-card-deleted-text')
    },
  },
  {
    title: 'Removed text',
    props: { ...text, href: REMOVED_HREF, removal: 'removed' },
    check: async ({ canvas, canvasElement }) => {
      await expect(canvasElement.textContent).not.toContain('pressed the lever')
      await expectNotice(canvas, canvasElement, 'Post removed', false)
      await expectCardLook(canvasElement, 'post-card-removed-text')
    },
  },
  {
    title: 'Removed image',
    props: { href: REMOVED_HREF, image: sampleImage('4-3'), kind: 'image', removal: 'removed' },
    check: async ({ canvas, canvasElement }) => {
      await expect(canvas.queryByAltText(sampleImage('4-3').alt)).toBeNull()
      await expectNotice(canvas, canvasElement, 'Post removed', false)
      await expectCardLook(canvasElement, 'post-card-removed-image')
    },
  },
  {
    title: 'Deleted link with flair',
    props: {
      flair: QUESTION,
      href: REMOVED_HREF,
      kind: 'link',
      removal: 'deleted',
      thumbnail: sampleThumbnail(1),
      thumbnailBlurred: sampleThumbnailBlurred(1),
      url: 'https://example.com/guides/first-dog/choosing-a-breeder',
    },
    check: async ({ canvas, canvasElement }) => {
      await expect(canvasElement.querySelector('a[target="_blank"]:not([popover] *)')).toBeNull()
      await expect(canvasElement.textContent).not.toContain('example.com')
      await expectNotice(canvas, canvasElement, 'Post deleted', true)
      await expectCardLook(canvasElement, 'post-card-deleted-link-with-flair')
    },
  },
  {
    title: 'Removed NSFW and spoiler',
    props: {
      gate: true,
      href: REMOVED_HREF,
      image: sampleImage('4-3'),
      kind: 'image',
      nsfw: true,
      removal: 'removed',
      spoiler: true,
    },
    check: async ({ canvas, canvasElement }) => {
      await expect(canvas.getByText('NSFW')).toBeVisible()
      await expect(canvas.getByText('Spoiler')).toBeVisible()
      await expect(canvasElement.querySelector('summary')).toBeNull()
      await expect(canvas.queryByText(/^View /)).toBeNull()
      await expectNotice(canvas, canvasElement, 'Post removed', false)
      await expectCardLook(canvasElement, 'post-card-removed-nsfw-spoiler')
    },
  },
]

/**
 * A text post the author deleted: the preview is gone and a gray "Post deleted" box is in its
 * place. A text post a moderator removed shows "Post removed". A removed picture post loses the
 * picture and the box that held its shape, so the notice is 56px high whatever the picture's shape
 * was. A deleted link post with a flair loses the address and the thumbnail, and the notice follows
 * the flair at the full width of the card. A removed post that is NSFW and a spoiler, with `gate`
 * on, keeps its tags and draws no cover or "View" button.
 *
 * @summary deleted and removed posts, each with a gray notice in place of the content
 */
export const Removed = meta.story({
  name: 'Removed',
  ...mergedStory(removedCases),
})
