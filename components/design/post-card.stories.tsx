import type { ComponentProps } from 'react'
import { expect, waitFor } from 'storybook/test'
import type { within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Action } from '@/components/design/action'
import { Button } from '@/components/design/button'
import { EmbedPreview, type EmbedPlayer } from '@/components/design/embed-preview'
import { Gallery, type GalleryItem } from '@/components/design/gallery'
import { GifMedia } from '@/components/design/gif-media'
import { PostCard } from '@/components/design/post-card'
import { REDGIFS, YOUTUBE } from '@/components/design/story/embed-players'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
  isCoarsePointer,
} from '@/components/design/story/play'
import columns from '@/components/design/story/post-card-column.module.css'
import { Remountable, remountStory } from '@/components/design/story/remount'
import {
  RATIOS,
  ratioOf,
  sampleAvatar,
  sampleBigBuckBunny,
  sampleRedgifsBlurred,
  sampleImage,
  sampleThumbnail,
  sampleThumbnailBlurred,
  sampleVideo,
  type RatioKey,
} from '@/components/design/story/sample-media'
import { SampleVideo } from '@/components/design/story/sample-video'
import { VotePost } from '@/components/design/vote'

const slots = {
  more: <Action aria-label="More" icon="more" place="comment" />,
  save: <Action aria-label="Save" icon="saved" label="Save" place="post" />,
  share: <Action icon="share" label="Share" place="post" />,
  vote: <VotePost count="1.2K" score={1204} vote="none" />,
}

const join = (
  <Button size="xs" variant="primary">
    Join
  </Button>
)

const base = {
  ...slots,
  commentCount: '84',
  commentLabel: '84 comments',
  community: { href: '/r/PugLife', name: 'PugLife', src: sampleAvatar(1) },
  dateTime: '2026-12-15T12:00:00.000Z',
  href: '/r/PugLife/comments/abc123/our_pug_learned_to_open_the_back_door',
  postId: 'abc123',
  time: '3 hr. ago',
  title: 'Our pug learned to open the back door',
}

const PREVIEW =
  'He pressed the lever handle with his paw, leaned on the door, and walked out into the yard like he had done it all his life. We watched it twice on the camera. I want to keep him safe, so I would like to know what people use: a lock, a different handle, or a gate. He is nine kilos, very determined, and fully able to learn a new trick if the old one stops working. Neighbors say he has been seen at their fence too, looking pleased with himself. The first time, we blamed the wind. The second time, we blamed ourselves. By the third time he was waiting for us to watch before he did it, tail wagging, and that is when we installed the camera. The vet says pugs are stubborn and clever in equal parts, and that a bored pug is a busy pug, so we have also bought a puzzle feeder and a longer lead.'

const LONG_TITLE =
  'After three seasons of failed attempts, a very long and detailed account of how I finally got my pug to stop opening the back door without losing a single sock, cushion, or the good blanket'

const text = { kind: 'text', preview: PREVIEW } as const

const meta = preview.meta({
  title: 'Components/Post card',
  component: PostCard,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div className={columns.column}>
        <Story />
      </div>
    ),
  ],
  args: base,
})

/** True from 768px wide, where the card has square-to-round corners and larger type. */
function isWide() {
  return matchMedia('(width >= 768px)').matches
}

/** Distance from the bottom of one box to the top of the next, in whole pixels. */
function gap(above: Element, below: Element) {
  return Math.round(below.getBoundingClientRect().top - above.getBoundingClientRect().bottom)
}

/**
 * Records every click that lands in the story and stops links from leaving it, so a play
 * function can say what a click reached.
 */
function recordClicks(canvasElement: HTMLElement) {
  const reached: string[] = []
  canvasElement.addEventListener('click', (event) => {
    const target = event.target as Element
    const link = target.closest('a')
    const button = target.closest('button')
    if (link) {
      event.preventDefault()
      reached.push(`link:${link.getAttribute('href')}`)
    } else if (button) {
      reached.push(`button:${button.getAttribute('aria-label') ?? button.textContent}`)
    }
  })
  return reached
}

const NSFW_IMAGE_HREF = '/r/DogTraining/comments/nsfw1/our_puppy_back_door'

/** Waits for every visible picture and every video poster, so a screenshot never catches a half-loaded card. */
async function pixelsReady(canvasElement: HTMLElement) {
  for (const img of canvasElement.querySelectorAll('img')) {
    if (img.checkVisibility()) img.loading = 'eager'
  }
  await waitFor(() =>
    expect(
      [...canvasElement.querySelectorAll('img')]
        .filter((img) => img.checkVisibility())
        .every((img) => img.complete && img.naturalWidth > 0),
    ).toBe(true),
  )
  await Promise.all(
    [...canvasElement.querySelectorAll('img')]
      .filter((img) => img.checkVisibility())
      .map((img) => img.decode()),
  )
  await Promise.all(
    [...canvasElement.querySelectorAll('video[poster]')].map((video) => {
      const poster = new window.Image()
      poster.src = (video as HTMLVideoElement).poster
      return poster.decode()
    }),
  )
  await new Promise((resolve) => setTimeout(resolve, 500))
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
}

/** The look the owner approved, for the card as it rests. */
async function expectCardLook(canvasElement: HTMLElement, name: string) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  await pixelsReady(canvasElement)
  await expectApprovedLook(canvasElement, name, { forcedStates: false })
}

/** The same file under a name no other story uses, so a request for it can only come from this story. */
function bust(src: string, token: string) {
  return `${src}${src.includes('?') ? '&' : '?'}probe=${token}`
}

/** The files the page has requested since the story started, whose address matches. Vite's own module fetches don't count. */
function requested(pattern: RegExp) {
  return performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((name) => pattern.test(name) && !name.includes('?import'))
}

/**
 * Proves nothing matching the pattern was requested. A file shows up in the timing list only
 * once its response finishes, so an empty list alone can't tell "never asked" from "still
 * loading". This loads a control picture from the same server, under a name of its own, after the
 * story has rendered, and waits for it to appear. Only then does it check the pattern. A slower
 * file could in theory still be in flight, but one that was asked for at render time is
 * almost always done before a fresh request from the same server.
 */
async function expectNotRequested(pattern: RegExp) {
  const token = `control-${crypto.randomUUID()}`
  const control = new window.Image()
  control.src = bust(sampleThumbnail(1), token)
  await waitFor(() => expect(requested(new RegExp(`probe=${token}`))).toHaveLength(1))
  await expect(requested(pattern)).toEqual([])
}

/** What a pointer would hit at the centre of the picture, brought on screen first. */
function hitOnPicture(picture: Element) {
  picture.scrollIntoView({ block: 'center' })
  const { height, left, top, width } = picture.getBoundingClientRect()
  return picture.ownerDocument.elementFromPoint(left + width / 2, top + height / 2)!
}

/** The element a pointer would hit at a point, brought on screen first. */
function hitAt(card: Element, x: number, y: number) {
  card.scrollIntoView({ block: 'center' })
  const { left, top } = card.getBoundingClientRect()
  return card.ownerDocument.elementFromPoint(left + x, top + y)!
}

/**
 * A text post. The preview shows 3 lines on a phone and 6 from 768px wide.
 *
 * @summary a feed post with a few lines of text
 */
export const Text = meta.story({
  args: text,
  play: async ({ canvas, canvasElement }) => {
    const wide = isWide()
    const card = canvas.getByRole('article', { name: 'Our pug learned to open the back door' })
    const header = card.querySelector('header')!
    const title = canvas.getByRole('heading', { level: 2 })
    const preview = canvasElement.querySelector('p')!
    const footer = card.querySelector('footer')!

    // reddit.com's card: 16px side padding, a 32px header that starts at the card's top edge.
    await expect(getComputedStyle(card).paddingLeft).toBe('16px')
    await expect(
      Math.round(header.getBoundingClientRect().top - card.getBoundingClientRect().top),
    ).toBe(0)
    await expect(boxOf(header).height).toBe(32)
    await expect(boxOf(card.querySelector('img')!)).toEqual({ width: 24, height: 24 })
    // Gaps: header to title 4, title to text 4 (8 from 768px), text box to the pills 8, which is 12 from the last line.
    await expect(gap(header, title)).toBe(4)
    await expect(gap(title, preview)).toBe(wide ? 8 : 4)
    await expect(gap(preview, footer.querySelector('button')!)).toBe(8)
    await expect(boxOf(footer.querySelector('button')!).height).toBe(32)
    await expect(getComputedStyle(card).borderRadius).toBe(wide ? '16px' : '0px')
    await expect(getComputedStyle(title).fontSize).toBe(wide ? '18px' : '16px')
    await expect(getComputedStyle(title).fontWeight).toBe('600')

    // The text clamps to 3 lines on a phone (60px, 64 with its padding) and 6 from 768px.
    await expect(boxOf(preview).height).toBe(wide ? 124 : 64)
    await expect(getComputedStyle(preview).fontSize).toBe('14px')
    await expect(getComputedStyle(preview).lineHeight).toBe('20px')
    await expect(boxOf(card).width).toBe(wide ? 620 : window.innerWidth)
    await expectCardLook(canvasElement, 'post-card-text')
  },
})

/**
 * Colors in light and dark: title, text, quiet text, and the card.
 *
 * @summary the text post's colors in both themes
 */
export const Colors = meta.story({
  args: text,
  play: async ({ canvas, canvasElement }) => {
    const card = canvas.getByRole('article')
    await expect(getComputedStyle(card).backgroundColor).toBe(
      byTheme('rgb(255, 255, 255)', 'rgb(14, 17, 19)'),
    )
    await expect(
      getComputedStyle(canvas.getByRole('link', { name: 'Our pug learned to open the back door' }))
        .color,
    ).toBe(byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'))
    await expect(getComputedStyle(canvasElement.querySelector('p')!).color).toBe(
      byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'),
    )
    await expect(getComputedStyle(canvas.getByRole('link', { name: 'r/PugLife' })).color).toBe(
      byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'),
    )
    await expect(getComputedStyle(canvasElement.querySelector('time')!).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    // The hairline under the card is the 10% black or white line.
    const hairline = getComputedStyle(card, '::after')
    await expect(hairline.height).toBe('1px')
    await expect(hairline.backgroundColor).toMatch(
      byTheme(
        /^rgba\(0, 0, 0, 0\.0?9\d*\)$|^rgba\(0, 0, 0, 0\.1\)$/,
        /^rgba\(255, 255, 255, 0\.0?9\d*\)$|^rgba\(255, 255, 255, 0\.1\)$/,
      ),
    )

    // With a mouse, the card fills on hover.
    if (await hoverWithMouse(card)) {
      await expect(getComputedStyle(card).backgroundColor).toBe(
        byTheme('rgb(246, 248, 249)', 'rgb(24, 28, 31)'),
      )
    }
  },
})

/**
 * An image post. The picture sits in a box with 16px corners and a 10% edge at every width, over a
 * full-strength copy of itself blurred 12px. The box is as high as the picture's shape asks,
 * between 220px and 540px.
 *
 * @summary a post with a picture on a blurred backdrop
 */
export const Image = meta.story({
  args: {
    kind: 'image',
    image: sampleImage('4-3'),
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wide = isWide()
    const reached = recordClicks(canvasElement)
    const picture = canvas.getByRole('img', { name: ratioOf('4-3').alt })
    const box = picture.parentElement!
    const title = canvas.getByRole('heading', { level: 2 })
    const footer = canvasElement.querySelector('footer')!
    await expect(canvasElement.querySelectorAll('img')).toHaveLength(3)
    // Box: the content width, 16px corners, 4:3.
    const width = wide ? 588 : window.innerWidth - 32
    await expect(boxOf(box).width).toBe(width)
    await expect(boxOf(box).height).toBe(Math.round((width * 3) / 4))
    await expect(getComputedStyle(box).borderRadius).toBe('16px')
    await expect(getComputedStyle(box).overflow).toBe('hidden')
    await expect(getComputedStyle(box, '::after').boxShadow).toContain('inset')
    await expect(getComputedStyle(picture).objectFit).toBe('contain')
    const backdrop = canvasElement.querySelector('img[aria-hidden="true"]')!
    await expect(getComputedStyle(backdrop).objectFit).toBe('cover')
    await expect(getComputedStyle(backdrop).filter).toBe('blur(12px)')
    await expect(getComputedStyle(backdrop).opacity).toBe('1')
    // Gaps: title to picture 4 (8 from 768px), picture to the pills 8.
    await expect(gap(title, box)).toBe(wide ? 8 : 4)
    await expect(gap(box, footer.querySelector('button')!)).toBe(8)
    // Clicking the picture opens the post: the card's link is what a pointer hits.
    const hit = hitOnPicture(picture)
    await expect(hit.closest('a')?.getAttribute('href')).toBe(base.href)
    await userEvent.click(hit)
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
    await expectCardLook(canvasElement, 'post-card-image')
  },
})

/**
 * A tall picture stops at 540px, and a very wide one is never shorter than 220px.
 *
 * @summary the picture box's 220px and 540px limits
 */
export const ImageLimits = meta.story({
  name: 'Image limits',
  args: {
    kind: 'image',
    image: sampleImage('1-3'),
  },
  play: async ({ canvas }) => {
    const box = canvas.getByRole('img', { name: ratioOf('1-3').alt }).parentElement!
    await expect(boxOf(box).height).toBe(540)
    // Stopping at 540px high never narrows the box.
    await expect(boxOf(box).width).toBe(isWide() ? 588 : window.innerWidth - 32)
  },
})

/**
 * A very wide picture is never shorter than 220px, so the box shows blurred bars above and
 * below it.
 *
 * @summary the picture box's 220px minimum
 */
export const WideImage = meta.story({
  name: 'Wide image',
  args: {
    kind: 'image',
    image: sampleImage('4-1'),
  },
  play: async ({ canvas }) => {
    const box = canvas.getByRole('img', { name: ratioOf('4-1').alt }).parentElement!
    await expect(boxOf(box).height).toBe(220)
    await expect(boxOf(box).width).toBe(isWide() ? 588 : window.innerWidth - 32)
  },
})

/**
 * A link post with a thumbnail: a slim card with the title and address on the left and a small
 * picture on the right. The address is written out in full, in the link color.
 *
 * @summary a post that links out, with a thumbnail
 */
export const Link = meta.story({
  args: {
    kind: 'link',
    thumbnail: sampleThumbnail(1),
    thumbnailBlurred: sampleThumbnailBlurred(1),
    title: 'A field guide to choosing a first dog and what to ask a breeder',
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  play: async ({ canvas, canvasElement }) => {
    const wide = isWide()
    const address = canvas.getByRole('link', { name: /^https:\/\/example\.com/ })
    const thumbnail = canvasElement.querySelector('a[tabindex="-1"]')!
    const title = canvas.getByRole('heading', { level: 2 })
    const header = canvasElement.querySelector('header')!
    // reddit.com's slim card: a 130x100 thumbnail (114x88 below 768px) with 8px corners.
    await expect(boxOf(thumbnail)).toEqual(
      wide ? { width: 130, height: 100 } : { width: 114, height: 88 },
    )
    await expect(getComputedStyle(thumbnail).borderRadius).toBe('8px')
    await expect(boxOf(thumbnail.querySelector('span')!)).toEqual({ width: 20, height: 20 })
    await expect(getComputedStyle(thumbnail.querySelector('span')!).backgroundColor).toBe(
      'rgba(0, 0, 0, 0.6)',
    )
    // The title and the thumbnail both start 4px under the header; the card's content is 4px apart.
    await expect(gap(header, title)).toBe(4)
    await expect(gap(header, thumbnail)).toBe(4)
    await expect(
      Math.round(thumbnail.getBoundingClientRect().left - title.getBoundingClientRect().right),
    ).toBeGreaterThanOrEqual(4)
    // The address: 600, 14px/20px from 768px and 12px/16px below, 4px (8) under the title.
    await expect(getComputedStyle(address).color).toBe(
      byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'),
    )
    await expect(getComputedStyle(address).fontWeight).toBe('600')
    await expect(getComputedStyle(address).fontSize).toBe(wide ? '14px' : '12px')
    await expect(gap(title, address)).toBe(wide ? 8 : 4)
    await expect(address.getAttribute('target')).toBe('_blank')
    // Thumbnail bottom to the pills is 8px.
    await expect(gap(thumbnail, canvasElement.querySelector('footer button')!)).toBe(8)
    await expectCardLook(canvasElement, 'post-card-link')
  },
})

/**
 * A link post with no thumbnail: the title and address use the full width.
 *
 * @summary a post that links out, without a thumbnail
 */
export const LinkNoThumbnail = meta.story({
  name: 'Link, no thumbnail',
  args: {
    kind: 'link',
    title: 'A field guide to choosing a first dog and what to ask a breeder',
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('a[tabindex="-1"]')).toBeNull()
    const title = canvas.getByRole('heading', { level: 2 })
    const card = canvas.getByRole('article')
    await expect(Math.round(title.getBoundingClientRect().width)).toBe(boxOf(card).width - 32)
  },
})

/**
 * A long address stays on one line and ends in an ellipsis.
 *
 * @summary a link post with a very long address
 */
export const LongAddress = meta.story({
  name: 'Long address',
  args: {
    kind: 'link',
    thumbnail: sampleThumbnail(1),
    title: 'Dog care notes',
    url: 'https://example.com/guides/first-dog/breeders/questions/health-testing/puppy-socialization-schedules-and-timelines',
  },
  play: async ({ canvas, canvasElement }) => {
    const address = canvas.getByRole('link', { name: /^https:\/\/example\.com/ })
    await expect(boxOf(address).height).toBe(isWide() ? 20 : 16)
    await expect(getComputedStyle(address).textOverflow).toBe('ellipsis')
    const card = canvasElement.querySelector('article')!
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
  },
})

/**
 * Add `nsfw` for the NSFW mark: its own 24px row between the header and the title.
 *
 * @summary a post with the NSFW mark
 */
export const Nsfw = meta.story({
  args: { ...text, nsfw: true },
  play: async ({ canvas, canvasElement }) => {
    const mark = canvas.getByText('NSFW')
    const header = canvasElement.querySelector('header')!
    const title = canvas.getByRole('heading', { level: 2 })
    await expect(getComputedStyle(mark).color).toBe(
      byTheme('rgb(178, 0, 127)', 'rgb(253, 174, 218)'),
    )
    await expect(mark.parentElement!.getBoundingClientRect().height).toBe(24)
    await expect(gap(header, mark.parentElement!)).toBe(4)
    // The mark's row is 24px high and the title starts right under it.
    await expect(gap(mark.parentElement!, title)).toBe(0)
    await expect(getComputedStyle(mark).fontSize).toBe('12px')
    // The 12px mark icon, 2px before the word, in the mark's color.
    const icon = mark.querySelector('svg')!
    await expect(boxOf(icon)).toEqual({ width: 12, height: 12 })
    await expect(getComputedStyle(mark).columnGap).toBe('2px')
    await expect(getComputedStyle(icon).color).toBe(
      byTheme('rgb(178, 0, 127)', 'rgb(253, 174, 218)'),
    )
  },
})

/**
 * An NSFW post's picture waits behind Reddit's blur gate: the photo blurred 40px under a dark
 * scrim, with a "View NSFW content" button. The box, corners and edge line are the normal image's.
 * The button is above the card's link, so pressing it reveals the photo and doesn't open the post.
 * Nothing says what the photo shows until it is revealed.
 *
 * @summary an NSFW image post behind a blur and a View button
 */
export const NsfwImage = meta.story({
  name: 'Nsfw image',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gate: true,
    image: { ...sampleImage('4-3'), src: bust(sampleImage('4-3').src, 'nsfw-image') },
    kind: 'image',
    nsfw: true,
    title: 'Our puppy learned to open the back door',
    community: { href: '/r/DogTraining', name: 'DogTraining', src: sampleAvatar(2) },
    href: NSFW_IMAGE_HREF,
    postId: 'nsfw1',
  },
  play: async ({ canvas, canvasElement }) => {
    const wide = isWide()
    const gate = canvasElement.querySelector('details')!
    const cover = canvasElement.querySelector('details img')!
    const button = canvas.getByText('View NSFW content').parentElement!
    await expect(gate.open).toBe(false)
    // Same box as the normal 4:3 image: content width, 16px corners, the box's own edge line.
    const box = gate.parentElement!
    const width = wide ? 588 : window.innerWidth - 32
    await expect(boxOf(box).width).toBe(width)
    await expect(
      Math.abs(box.getBoundingClientRect().height - (width * 3) / 4),
    ).toBeLessThanOrEqual(1)
    await expect(getComputedStyle(box).borderRadius).toBe('16px')
    await expect(getComputedStyle(box, '::after').boxShadow).toContain('inset')
    // The cover is the photo blurred 40px, reaching past the box so no sharp edge shows.
    await expect(getComputedStyle(cover).filter).toBe('blur(40px)')
    await expect(getComputedStyle(cover.parentElement!).inset).toBe('-80px')
    await expect(getComputedStyle(box).overflow).toBe('hidden')
    // A #000 60% scrim, and the small media button on it.
    const scrim = canvasElement.querySelector('summary > span:nth-of-type(2)')!
    await expect(getComputedStyle(scrim).backgroundColor).toBe('rgba(0, 0, 0, 0.6)')
    await expect(boxOf(button).height).toBe(34)
    await expect(getComputedStyle(button).fontWeight).toBe('700')
    await expect(getComputedStyle(button).borderRadius).toBe('999px')
    await expect(getComputedStyle(button).color).toBe('rgb(255, 255, 255)')
    const b = button.getBoundingClientRect()
    const r = box.getBoundingClientRect()
    await expect(Math.abs(b.left + b.width / 2 - (r.left + r.width / 2))).toBeLessThanOrEqual(1)
    await expect(Math.abs(b.top + b.height / 2 - (r.top + r.height / 2))).toBeLessThanOrEqual(1)
    // Nothing gives the picture away: no description, no sharp copy drawn.
    const photo = canvasElement.querySelector(`img[alt="${ratioOf('4-3').alt}"]`)!
    await expect(
      photo.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }),
    ).toBe(false)

    // Only the blurred copy was requested: the sharp picture waits for the button.
    await expect(cover.getAttribute('src')).toContain('blurred-image-4-3')
    await expectNotRequested(/probe=nsfw-image/)
    await expect(requested(/image-4-3\.jpg/).filter((name) => !name.includes('blurred'))).toEqual(
      [],
    )
    // The button is above the card link.
    button.scrollIntoView({ block: 'center' })
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
    await expect(button.closest('summary')!.contains(hit)).toBe(true)
    // The story rests closed, with the button showing.
    await expect(gate.open).toBe(false)
    await expectCardLook(canvasElement, 'post-card-nsfw-image')
  },
})

/**
 * Pressing "View NSFW content" reveals the photo as any image shows, with its description, and
 * doesn't open the post. The story starts closed and presses the button.
 *
 * @summary an NSFW image post after the button is pressed
 */
export const NsfwImageRevealed = meta.story({
  name: 'Nsfw image revealed',
  args: NsfwImage.input.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reached = recordClicks(canvasElement)
    const gate = canvasElement.querySelector('details')!
    const photo = canvasElement.querySelector(`img[alt="${ratioOf('4-3').alt}"]`)!
    await expect(gate.open).toBe(false)
    await userEvent.click(canvas.getByText('View NSFW content'))
    await expect(gate.open).toBe(true)
    await expect(reached.filter((entry) => entry.startsWith('link:'))).toEqual([])
    await waitFor(() =>
      expect(photo.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })).toBe(
        true,
      ),
    )
    await expect(canvas.getByRole('img', { name: ratioOf('4-3').alt })).toBeVisible()
    await expect(canvas.getByText('NSFW')).toBeVisible()
    await expect(canvas.getByText('View NSFW content').checkVisibility()).toBe(false)
    // A click on the revealed picture opens the post.
    const hit = hitOnPicture(photo)
    await expect(hit.closest('a')?.getAttribute('href')).toBe(NSFW_IMAGE_HREF)
    await userEvent.click(hit)
    await expect(reached.at(-1)).toBe(`link:${NSFW_IMAGE_HREF}`)

    // Focus stays on the summary, which now reads "Hide NSFW content" and shows only while it has
    // keyboard focus. Activating it covers the picture again.
    const summary = gate.querySelector('summary')!
    summary.focus({ focusVisible: true } as FocusOptions)
    await expect(document.activeElement).toBe(summary)
    await expect(canvas.getByText('Hide NSFW content').checkVisibility()).toBe(true)
    await expect(getComputedStyle(summary).opacity).toBe('1')
    await expect(summary.innerText).toBe('Hide NSFW content')
    await expect(getComputedStyle(summary).pointerEvents).toBe('none')
    summary.blur()
    await expect(getComputedStyle(summary).opacity).toBe('0')
    summary.focus({ focusVisible: true } as FocusOptions)
    summary.click()
    await expect(gate.open).toBe(false)
    await expect(document.activeElement).toBe(summary)
    await expect(summary.innerText).toBe('View NSFW content')
  },
})

/** A player made here, not taken from the samples: a lazy picture and a lazy frame, each under its own probe name. */
function ProbePlayer() {
  return (
    <>
      {/* oxlint-disable-next-line nextjs/no-img-element -- the probe needs a plain lazy img, not next/image */}
      <img
        alt="Probe"
        height={90}
        loading="lazy"
        src={bust(sampleImage('1-1').src, 'lazy-image')}
        width={160}
      />
      <iframe
        loading="lazy"
        src={bust(sampleVideo('16-9').poster, 'lazy-frame')}
        title="Probe frame"
      />
    </>
  )
}

/**
 * The gate holds back whatever the player slot puts in `<details>`, but only media that waits to
 * be seen: a lazy image, `preload="none"`, a lazy frame. This story's player is made here, not
 * taken from the samples, and loads a lazy picture and a lazy frame on sight. Neither is
 * requested before the button is pressed, and the picture is requested right after.
 *
 * @summary the closed gate requests nothing a player marks lazy
 */
export const SpoilerLazyPlayer = meta.story({
  name: 'Spoiler lazy player',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gate: true,
    kind: 'video',
    spoiler: true,
    title: 'A player that loads when it is seen',
    video: {
      blurred: sampleVideo('16-9').blurred,
      height: 9,
      player: <ProbePlayer />,
      width: 16,
    },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expectNotRequested(/probe=lazy-/)
    await userEvent.click(canvas.getByText('View spoiler'))
    await waitFor(() => expect(requested(/probe=lazy-image/)).toHaveLength(1))
    await expect(canvasElement.querySelector('details')!.open).toBe(true)
  },
})

/**
 * A link post's thumbnail is blurred the same way, with no button. The address stays readable.
 *
 * @summary an NSFW link post with a blurred thumbnail
 */
export const NsfwLink = meta.story({
  name: 'Nsfw link',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gate: true,
    kind: 'link',
    nsfw: true,
    community: { href: '/r/DogTraining', name: 'DogTraining', src: sampleAvatar(2) },
    href: '/r/DogTraining/comments/nsfw3/first_dog_guide',
    postId: 'nsfw3',
    thumbnail: bust(sampleThumbnail(1), 'nsfw-link'),
    thumbnailBlurred: sampleThumbnailBlurred(1),
    title: 'A field guide to choosing a first dog and what to ask a breeder',
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  play: async ({ canvas, canvasElement }) => {
    const thumbnail = canvasElement.querySelector('a[tabindex="-1"]')!
    await expect(getComputedStyle(thumbnail.querySelector('img')!).filter).toBe('blur(40px)')
    await expect(getComputedStyle(thumbnail).overflow).toBe('hidden')
    await expect(
      getComputedStyle(thumbnail.querySelector('span[class*="scrim"]')!).backgroundColor,
    ).toBe('rgba(0, 0, 0, 0.6)')
    await expect(thumbnail.querySelector('img')!.getAttribute('src')).toContain('blurred-thumb-1')
    await expectNotRequested(/probe=nsfw-link/)
    await expect(canvas.queryByText('View NSFW content')).toBeNull()
    await expect(canvasElement.querySelector('details')).toBeNull()
    await expect(canvas.getByRole('link', { name: /^https:\/\/example\.com/ })).toBeVisible()
  },
})

const SPOILER_HREF = '/r/PugLife/comments/spoil1/our_pug_learned_to_open_the_back_door'

/** What a covered post must show before the button: the box closed, the name of the button, and a tap area. */
async function expectCovered(canvasElement: HTMLElement, label: string) {
  const gate = canvasElement.querySelector('details')!
  const summary = gate.querySelector('summary')!
  await expect(gate.open).toBe(false)
  await expect(summary.innerText).toBe(label)
  await expect(boxOf(summary.querySelector('span[class*="gateButton"]')!).height).toBe(34)
  await expectTapArea(summary)
  return { gate, summary }
}

/**
 * Presses the cover's button and checks it reveals without opening the post, then that the
 * summary reads the matching "Hide" label while it has keyboard focus and works from the keyboard.
 */
async function expectRevealAndKeyboard(
  canvasElement: HTMLElement,
  userEvent: {
    click: (element: Element) => Promise<void>
    keyboard: (keys: string) => Promise<void>
  },
  label: string,
  hideLabel: string,
) {
  const reached = recordClicks(canvasElement)
  const gate = canvasElement.querySelector('details')!
  const summary = gate.querySelector('summary')!
  await userEvent.click(summary)
  await expect(gate.open).toBe(true)
  await expect(reached.filter((entry) => entry.startsWith('link:'))).toEqual([])
  summary.focus({ focusVisible: true } as FocusOptions)
  await expect(summary.innerText).toBe(hideLabel)
  await expect(getComputedStyle(summary).opacity).toBe('1')
  // user-event doesn't turn Enter or Space on a summary into a click, so the activation is a click on the focused summary.
  summary.click()
  await expect(gate.open).toBe(false)
  await expect(document.activeElement).toBe(summary)
  await expect(summary.innerText).toBe(label)
  summary.click()
  await expect(gate.open).toBe(true)
  summary.blur()
  await expect(getComputedStyle(summary).opacity).toBe('0')
  return reached
}

/**
 * A spoiler post's picture waits behind the same cover as an NSFW one: the blurred copy, the
 * 60% scrim and a button, here "View spoiler". Pressing it reveals the photo and doesn't open the
 * post, a click elsewhere on the card still does, and the button works from the keyboard.
 *
 * @summary a spoiler image post behind a blur and a View spoiler button
 */
export const SpoilerImage = meta.story({
  name: 'Spoiler image',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gate: true,
    image: { ...sampleImage('4-3'), src: bust(sampleImage('4-3').src, 'spoiler-image') },
    kind: 'image',
    spoiler: true,
    href: SPOILER_HREF,
    postId: 'spoil1',
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { gate } = await expectCovered(canvasElement, 'View spoiler')
    const cover = gate.querySelector('img')!
    const box = gate.parentElement!
    await expect(getComputedStyle(box).borderRadius).toBe('16px')
    await expect(getComputedStyle(cover).filter).toBe('blur(40px)')
    await expect(cover.getAttribute('src')).toContain('blurred-image-4-3')
    const scrim = canvasElement.querySelector('summary > span:nth-of-type(2)')!
    await expect(getComputedStyle(scrim).backgroundColor).toBe('rgba(0, 0, 0, 0.6)')
    const photo = canvasElement.querySelector(`img[alt="${ratioOf('4-3').alt}"]`)!
    await expect(
      photo.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }),
    ).toBe(false)
    await expectNotRequested(/probe=spoiler-image/)
    await expect(canvas.getByText('Spoiler')).toBeVisible()
    await expect(canvas.getByRole('heading', { level: 2 })).toBeVisible()

    await expectCardLook(canvasElement, 'post-card-spoiler-image')
    const reached = await expectRevealAndKeyboard(
      canvasElement,
      userEvent,
      'View spoiler',
      'Hide spoiler',
    )
    await waitFor(() =>
      expect(photo.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })).toBe(
        true,
      ),
    )
    const hit = hitOnPicture(photo)
    await userEvent.click(hit)
    await expect(reached.at(-1)).toBe(`link:${SPOILER_HREF}`)
  },
})

/**
 * A spoiler video shows its poster blurred, not a player. Nothing loads or plays until the
 * button is pressed.
 *
 * @summary a spoiler video post behind a blur and a View spoiler button
 */
export const SpoilerVideo = meta.story({
  name: 'Spoiler video',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gate: true,
    kind: 'video',
    spoiler: true,
    title: 'Bumblebee working the flowers, 16:9',
    community: { href: '/r/Bumblebees', name: 'Bumblebees' },
    href: '/r/Bumblebees/comments/spoil2/bumblebee_flowers',
    postId: 'spoil2',
    video: {
      height: 9,
      player: <SampleVideo lazy ratio="16-9" />,
      blurred: sampleVideo('16-9').blurred,
      width: 16,
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const { gate } = await expectCovered(canvasElement, 'View spoiler')
    const video = canvasElement.querySelector('video')!
    await expect(video).not.toBeVisible()
    await expect(video.paused).toBe(true)
    await expect(video.readyState).toBe(0)
    await expectNotRequested(/video-16-9\.webm|(^|\/)poster-16-9\.jpg/)
    await expect(gate.querySelector('summary img')!.getAttribute('src')).toContain(
      'blurred-poster-16-9',
    )
    await expectRevealAndKeyboard(canvasElement, userEvent, 'View spoiler', 'Hide spoiler')
    await expect(video).toBeVisible()
    await expect(video.paused).toBe(true)
  },
})

/**
 * A spoiler text post replaces its preview with an 88px cover and the same button. The words
 * sit inside the closed `<details>`, so nothing shows or reads them first, and no blurred copy
 * of them is drawn. Revealing shows the text.
 *
 * @summary a spoiler text post under an 88px cover
 */
export const SpoilerText = meta.story({
  name: 'Spoiler text',
  args: { ...text, gate: true, href: SPOILER_HREF, postId: 'spoil3', spoiler: true },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { gate, summary } = await expectCovered(canvasElement, 'View spoiler')
    const words = PREVIEW.slice(0, 30)
    const preview = [...canvasElement.querySelectorAll('p')].find((p) =>
      p.textContent?.startsWith(words),
    )!
    await expect(boxOf(gate).height).toBe(88)
    await expect(getComputedStyle(summary).borderRadius).toBe('16px')
    await expect(boxOf(gate).width).toBe(isWide() ? 588 : window.innerWidth - 32)
    // The words are in the closed details: not drawn, and not in the accessibility tree.
    await expect(gate.contains(preview)).toBe(true)
    await expect(summary.contains(preview)).toBe(false)
    await expect(
      preview.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }),
    ).toBe(false)
    // Find in page searches a closed details and opens it, so the closed text isn't rendered at all.
    await expect(getComputedStyle(preview).display).toBe('none')
    await expect(summary.querySelector('img')).toBeNull()
    await expect(summary.textContent).not.toContain('pug')
    await expect(canvasElement.innerText).not.toContain(words)
    await expect(canvas.getByText('Spoiler')).toBeVisible()
    await expect(canvas.getByRole('heading', { level: 2 })).toBeVisible()

    await expectCardLook(canvasElement, 'post-card-spoiler-text')
    // A click elsewhere on the card opens the post, the button doesn't.
    const reached = recordClicks(canvasElement)
    const card = canvas.getByRole('article')
    await userEvent.click(hitAt(card, card.getBoundingClientRect().width - 6, 40))
    await expect(reached.at(-1)).toBe(`link:${SPOILER_HREF}`)
    reached.length = 0

    const clicks = await expectRevealAndKeyboard(
      canvasElement,
      userEvent,
      'View spoiler',
      'Hide spoiler',
    )
    await expect(getComputedStyle(preview).display).not.toBe('none')
    await expect(preview).toBeVisible()
    await expect(canvasElement.innerText).toContain(words)
    await expect(boxOf(gate).height).toBe(boxOf(preview).height)
    // A click on the open text opens the post.
    const hit = hitOnPicture(preview)
    await userEvent.click(hit)
    await expect(clicks.at(-1)).toBe(`link:${SPOILER_HREF}`)
  },
})

/**
 * The text cover on a 360px screen (328px of content): still 88px high, with the button centered.
 *
 * @summary a spoiler text post on a 360px screen
 */
export const SpoilerTextAt360 = meta.story({
  name: 'Spoiler text at 360px',
  args: SpoilerText.input.args,
  decorators: [
    (Story) => (
      <div className={columns.narrow}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const { gate, summary } = await expectCovered(canvasElement, 'View spoiler')
    const card = canvasElement.querySelector('article')!
    await expect(boxOf(card).width).toBe(360)
    await expect(boxOf(gate)).toEqual({ width: 328, height: 88 })
    const button = summary.querySelector('span[class*="gateButton"]')!.getBoundingClientRect()
    const box = gate.getBoundingClientRect()
    await expect(
      Math.abs(button.left + button.width / 2 - (box.left + box.width / 2)),
    ).toBeLessThanOrEqual(1)
    await expect(
      Math.abs(button.top + button.height / 2 - (box.top + box.height / 2)),
    ).toBeLessThanOrEqual(1)
    await expect(canvasElement.innerText).not.toContain(PREVIEW.slice(0, 30))
  },
})

/**
 * A spoiler link post keeps its thumbnail covered, with no button, like an NSFW one. The
 * address stays readable.
 *
 * @summary a spoiler link post with a blurred thumbnail
 */
export const SpoilerLink = meta.story({
  name: 'Spoiler link',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gate: true,
    kind: 'link',
    spoiler: true,
    community: { href: '/r/DogTraining', name: 'DogTraining', src: sampleAvatar(2) },
    href: '/r/DogTraining/comments/spoil4/first_dog_guide',
    postId: 'spoil4',
    thumbnail: bust(sampleThumbnail(1), 'spoiler-link'),
    thumbnailBlurred: sampleThumbnailBlurred(1),
    title: 'A field guide to choosing a first dog and what to ask a breeder',
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  play: async ({ canvas, canvasElement }) => {
    const thumbnail = canvasElement.querySelector('a[tabindex="-1"]')!
    await expect(getComputedStyle(thumbnail.querySelector('img')!).filter).toBe('blur(40px)')
    await expect(thumbnail.querySelector('img')!.getAttribute('src')).toContain('blurred-thumb-1')
    await expect(
      getComputedStyle(thumbnail.querySelector('span[class*="scrim"]')!).backgroundColor,
    ).toBe('rgba(0, 0, 0, 0.6)')
    await expectNotRequested(/probe=spoiler-link/)
    await expect(canvas.queryByText(/View spoiler/)).toBeNull()
    await expect(canvasElement.querySelector('details')).toBeNull()
    await expectCardLook(canvasElement, 'post-card-spoiler-link')
    await expect(canvas.getByRole('link', { name: /^https:\/\/example\.com/ })).toBeVisible()
  },
})

/**
 * A post that is NSFW and a spoiler gets one cover and one button, "View NSFW content &
 * spoilers". One press clears both.
 *
 * @summary an NSFW spoiler image post behind one cover and one button
 */
export const NsfwSpoilerImage = meta.story({
  name: 'Nsfw and spoiler image',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gate: true,
    image: { ...sampleImage('4-3'), src: bust(sampleImage('4-3').src, 'both-image') },
    kind: 'image',
    nsfw: true,
    spoiler: true,
    href: SPOILER_HREF,
    postId: 'spoil5',
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await expectCovered(canvasElement, 'View NSFW content & spoilers')
    await expect(canvasElement.querySelectorAll('details')).toHaveLength(1)
    await expect(canvasElement.querySelectorAll('summary')).toHaveLength(1)
    await expect(canvas.getByText('NSFW')).toBeVisible()
    await expect(canvas.getByText('Spoiler')).toBeVisible()
    await expectNotRequested(/probe=both-image/)
    const photo = canvasElement.querySelector(`img[alt="${ratioOf('4-3').alt}"]`)!
    await expect(
      photo.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }),
    ).toBe(false)
    await expectCardLook(canvasElement, 'post-card-nsfw-spoiler-image')
    await expectRevealAndKeyboard(
      canvasElement,
      userEvent,
      'View NSFW content & spoilers',
      'Hide NSFW content & spoilers',
    )
    await waitFor(() =>
      expect(photo.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })).toBe(
        true,
      ),
    )
  },
})

/**
 * A spoiler picture with no blurred copy is covered by a plain dark box under the scrim. The
 * sharp file is never a source of the cover and isn't requested before the button is pressed.
 *
 * @summary a spoiler image post with no blurred copy
 */
export const SpoilerImageNoBlurredCopy = meta.story({
  name: 'Spoiler image, no blurred copy',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gate: true,
    image: {
      alt: sampleImage('4-3').alt,
      height: sampleImage('4-3').height,
      src: bust(sampleImage('4-3').src, 'spoiler-plain'),
      width: sampleImage('4-3').width,
    },
    kind: 'image',
    spoiler: true,
    href: SPOILER_HREF,
    postId: 'spoil6',
  },
  play: async ({ canvasElement, userEvent }) => {
    const { summary } = await expectCovered(canvasElement, 'View spoiler')
    await expect(summary.querySelector('img')).toBeNull()
    const frame = summary.querySelector('span[class*="coverFrame"]')!
    await expect(getComputedStyle(frame).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    await expectNotRequested(/probe=spoiler-plain/)
    await expectRevealAndKeyboard(canvasElement, userEvent, 'View spoiler', 'Hide spoiler')
  },
})

/**
 * The Join button shows only for a community the reader hasn't joined. It sits left of "...".
 * The two sit at the right of the header, and the "..." icon lines up with the content's right
 * edge.
 *
 * @summary a post from a community the reader hasn't joined
 */
export const WithJoin = meta.story({
  name: 'With Join',
  args: { ...text, join },
  play: async ({ canvas, canvasElement }) => {
    const button = canvas.getByRole('button', { name: 'Join' })
    const more = canvas.getByRole('button', { name: 'More' })
    const card = canvasElement.querySelector('article')!
    await expect(boxOf(button).height).toBe(24)
    await expect(getComputedStyle(button).paddingLeft).toBe('11px')
    await expect(getComputedStyle(button).paddingRight).toBe('11px')
    await expect(Math.abs(button.getBoundingClientRect().width - 49.5)).toBeLessThanOrEqual(2)
    await expect(getComputedStyle(button).backgroundColor).toBe(
      byTheme('rgb(0, 0, 0)', 'rgb(238, 241, 243)'),
    )
    await expect(getComputedStyle(button).color).toBe(byTheme('rgb(255, 255, 255)', 'rgb(0, 0, 0)'))
    await expect(boxOf(more)).toEqual({ width: 32, height: 32 })
    await expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(
      more.getBoundingClientRect().left,
    )
    // The icon, not the 32px button, sits on the content edge (16px in from the card's edge).
    const icon = more.querySelector('svg')!.getBoundingClientRect()
    await expect(Math.round(card.getBoundingClientRect().right - icon.right)).toBe(16)
    await expectTapArea(button)
    await expectTapArea(more)
  },
})

/** The queries a story's `canvas` offers. */
type Canvas = ReturnType<typeof within>

/**
 * Checks the crowded header: community, dot, time, mark, status icons, Join and "..." sit in one
 * row, left to right, with no box over another, and nothing but the "..." passes the card's
 * 16px padding.
 */
async function expectCrowdedHeaderFits(canvas: Canvas, canvasElement: HTMLElement, width: number) {
  const card = canvasElement.querySelector('article')!
  await expect(boxOf(card).width).toBe(width)
  const header = card.querySelector('header')!
  const link = canvas.getByRole('link', { name: /^r\/PugLife/ })
  const boxes = [
    link.querySelector('img')!,
    link.querySelector(':scope > span:last-child')!,
    header.querySelector('[aria-hidden="true"]')!,
    card.querySelector('time')!,
    canvas.getByRole('img', { name: 'Post distinguished by admin' }),
    ...['Stickied post', 'Locked post', 'Archived post'].map((name) =>
      canvas.getByRole('img', { name }),
    ),
    canvas.getByRole('button', { name: 'Join' }),
    canvas.getByRole('button', { name: 'More' }).querySelector('svg')!,
  ].map((el) => el.getBoundingClientRect())
  const cardRect = card.getBoundingClientRect()
  const center = (rect: DOMRect) => rect.top + rect.height / 2
  for (const [index, rect] of boxes.entries()) {
    if (index > 0) await expect(boxes[index - 1]!.right).toBeLessThanOrEqual(rect.left + 0.5)
    await expect(rect.right).toBeLessThanOrEqual(cardRect.right - 16 + 0.5)
    await expect(Math.abs(center(rect) - center(boxes[0]!))).toBeLessThanOrEqual(1)
  }
  await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
  await expect(boxOf(header).height).toBe(32)
}

const GOLD = 'rgb(183, 136, 0)'
const GOLD_DARK = 'rgb(221, 189, 55)'

/** The status icon named `name` in the header: its box, color and what a click on it reaches. */
async function expectMark(canvas: Canvas, name: string, color: string) {
  const mark = canvas.getByRole('img', { name })
  await expect(boxOf(mark)).toEqual({ width: 20, height: 12 })
  await expect(boxOf(mark.querySelector('svg')!)).toEqual({ width: 12, height: 12 })
  await expect(getComputedStyle(mark).paddingLeft).toBe('4px')
  await expect(getComputedStyle(mark).color).toBe(color)
  // A click on the mark reaches the card's link, as it does on flair.
  const rect = mark.getBoundingClientRect()
  const hit = mark.ownerDocument.elementFromPoint(
    rect.left + rect.width / 2,
    rect.top + rect.height / 2,
  )
  await expect(hit?.closest('a')?.getAttribute('href')).toBe(base.href)
  return mark
}

/**
 * Add `pinned` for the stickied icon: 12px, in moderator green, in the header's right group
 * left of "...". It is named "Stickied post" for screen readers, and a click on it opens the post.
 *
 * @summary a pinned post
 */
export const Pinned = meta.story({
  args: { ...text, pinned: true },
  play: async ({ canvas, canvasElement }) => {
    const mark = await expectMark(
      canvas,
      'Stickied post',
      byTheme('rgb(0, 138, 16)', 'rgb(70, 209, 96)'),
    )
    await expect(mark.getBoundingClientRect().right).toBeLessThanOrEqual(
      canvas.getByRole('button', { name: 'More' }).getBoundingClientRect().left,
    )
    await expect(boxOf(canvasElement.querySelector('header')!).height).toBe(32)
  },
})

/**
 * Add `locked` for the lock icon, in gold. The notice that comments are closed belongs on the
 * post page, so the card doesn't draw it.
 *
 * @summary a locked post
 */
export const Locked = meta.story({
  args: { ...text, locked: true },
  play: async ({ canvas }) => {
    await expectMark(canvas, 'Locked post', byTheme(GOLD, GOLD_DARK))
    await expect(canvas.queryByText(/New comments cannot be posted/)).toBeNull()
  },
})

/**
 * Add `archived` for the archive icon, in the same gold as the lock.
 *
 * @summary an archived post
 */
export const Archived = meta.story({
  args: { ...text, archived: true },
  play: async ({ canvas }) => {
    await expectMark(canvas, 'Archived post', byTheme(GOLD, GOLD_DARK))
  },
})

/**
 * All three marks and Join on a 360px screen. They run in the order pinned, locked, archived,
 * left of Join and "...". Nothing overlaps or overflows: the community name gives up room first.
 *
 * @summary every status mark with Join on a 360px screen
 */
export const AllMarksAt360 = meta.story({
  name: 'All marks at 360px',
  args: { ...text, archived: true, distinguished: 'admin', join, locked: true, pinned: true },
  decorators: [
    (Story) => (
      <div className={columns.narrow}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, canvasElement }) => {
    await expectCrowdedHeaderFits(canvas, canvasElement, 360)
    // Next to Join and the icons, the mark is its icon alone, and keeps its name.
    const mark = canvas.getByRole('img', { name: 'Post distinguished by admin' })
    await expect(mark.getBoundingClientRect().width).toBe(12)
    await expect(canvas.getByRole('link', { name: /^r\/PugLife/ }).clientWidth).toBeGreaterThan(40)
    await expectCardLook(canvasElement, 'post-card-all-marks-360')
  },
})

/**
 * The same header at 320px, the narrowest screen: the community name gives up room, down to an
 * ellipsis or the avatar alone, and nothing overlaps or passes the card's padding.
 *
 * @summary every status mark, ADMIN and Join on a 320px screen
 */
export const AllMarksAt320 = meta.story({
  name: 'All marks at 320px',
  args: { ...text, archived: true, distinguished: 'admin', join, locked: true, pinned: true },
  decorators: [
    (Story) => (
      <div className={columns.narrowest}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, canvasElement }) => {
    await expectCrowdedHeaderFits(canvas, canvasElement, 320)
  },
})

/**
 * Add `spoiler` for the Spoiler tag, in the NSFW mark's row. On its own it is the tag only: with
 * `gate` the post's media or text is covered (see the spoiler stories).
 *
 * @summary a post with the Spoiler tag
 */
export const Spoiler = meta.story({
  args: { ...text, spoiler: true },
  play: async ({ canvas, canvasElement }) => {
    const tag = canvas.getByText('Spoiler')
    await expect(canvas.queryByText('NSFW')).toBeNull()
    await expect(getComputedStyle(tag).color).toBe(byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'))
    await expect(getComputedStyle(tag).fontSize).toBe('12px')
    await expect(getComputedStyle(tag).lineHeight).toBe('16px')
    await expect(boxOf(tag.querySelector('svg')!)).toEqual({ width: 12, height: 12 })
    await expect(getComputedStyle(tag).columnGap).toBe('2px')
    await expect(boxOf(tag.parentElement!).height).toBe(24)
    await expect(gap(canvasElement.querySelector('header')!, tag.parentElement!)).toBe(4)
  },
})

/**
 * With both, the tags share one row: NSFW first, then Spoiler 8px after it.
 *
 * @summary a post with the NSFW and Spoiler tags
 */
export const NsfwAndSpoiler = meta.story({
  name: 'NSFW and spoiler',
  args: { ...text, nsfw: true, spoiler: true },
  play: async ({ canvas, canvasElement }) => {
    const nsfw = canvas.getByText('NSFW')
    const spoiler = canvas.getByText('Spoiler')
    await expect(nsfw.parentElement).toBe(spoiler.parentElement)
    await expect(
      Math.round(spoiler.getBoundingClientRect().left - nsfw.getBoundingClientRect().right),
    ).toBe(8)
    await expect(getComputedStyle(nsfw).color).toBe(
      byTheme('rgb(178, 0, 127)', 'rgb(253, 174, 218)'),
    )
    await expect(boxOf(nsfw.parentElement!).height).toBe(24)
    await expectCardLook(canvasElement, 'post-card-nsfw-and-spoiler')
  },
})

/**
 * `distinguished="moderator"` adds a shield and MOD after the time: 12px, semibold, uppercase,
 * in moderator green. Next to Join or a status icon on a narrow card it shrinks to the icon.
 *
 * @summary a post a moderator distinguished
 */
export const Moderator = meta.story({
  args: { ...text, distinguished: 'moderator' },
  play: async ({ canvas, canvasElement }) => {
    const mark = canvas.getByRole('img', { name: 'Post distinguished by moderator' })
    const style = getComputedStyle(mark)
    await expect(mark.textContent).toBe('MOD')
    await expect(style.color).toBe(byTheme('rgb(0, 138, 16)', 'rgb(70, 209, 96)'))
    await expect(style.fontSize).toBe('12px')
    await expect(style.fontWeight).toBe('600')
    await expect(style.textTransform).toBe('uppercase')
    await expect(style.letterSpacing).not.toBe('normal')
    await expect(boxOf(mark.querySelector('svg')!)).toEqual({ width: 12, height: 12 })
    await expect(mark.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      canvasElement.querySelector('time')!.getBoundingClientRect().right,
    )
    await expectCardLook(canvasElement, 'post-card-moderator')
  },
})

/**
 * `distinguished="admin"` adds the admin mark and ADMIN, in orange-red.
 *
 * @summary a post an admin distinguished
 */
export const Admin = meta.story({
  args: { ...text, distinguished: 'admin' },
  play: async ({ canvas, canvasElement }) => {
    const mark = canvas.getByRole('img', { name: 'Post distinguished by admin' })
    await expect(mark.textContent).toBe('ADMIN')
    await expect(getComputedStyle(mark).color).toBe(byTheme('rgb(217, 57, 0)', 'rgb(255, 69, 0)'))
    await expect(boxOf(mark.querySelector('svg')!)).toEqual({ width: 12, height: 12 })
    await expectCardLook(canvasElement, 'post-card-admin')
  },
})

/**
 * Without a thumbnail, a long title wraps to as many lines as it needs. It is never clamped.
 *
 * @summary a post with a very long title
 */
export const LongTitle = meta.story({
  name: 'Long title',
  args: { ...text, title: LONG_TITLE },
  play: async ({ canvas, canvasElement }) => {
    const title = canvas.getByRole('heading', { level: 2 })
    const lineHeight = isWide() ? 24 : 20
    await expect(boxOf(title).height).toBeGreaterThan(lineHeight * 2)
    await expect(boxOf(title).height % lineHeight).toBe(0)
    const card = canvasElement.querySelector('article')!
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
  },
})

/**
 * A long community name gets an ellipsis, and the time and the "..." button stay on screen.
 *
 * @summary a post from a community with a very long name
 */
export const LongCommunityName = meta.story({
  name: 'Long community name',
  args: {
    ...text,
    community: {
      href: '/r/PugsAndOtherSnortyDogBreedsForBeginnersAndExpertsWhoLoveBlankets',
      name: 'PugsAndOtherSnortyDogBreedsForBeginnersAndExpertsWhoLoveBlankets',
      src: sampleAvatar(1),
    },
    join,
  },
  play: async ({ canvas, canvasElement }) => {
    const card = canvasElement.querySelector('article')!
    const link = canvas.getByRole('link', { name: /^r\/PugsAndOther/ })
    const time = canvasElement.querySelector('time')!
    const more = canvas.getByRole('button', { name: 'More' })
    await expect(boxOf(link.querySelector('img')!).width).toBe(24)
    await expect(link.scrollWidth).toBeGreaterThan(link.clientWidth - 1)
    await expect(link.getBoundingClientRect().right).toBeLessThanOrEqual(
      time.getBoundingClientRect().left,
    )
    await expect(time.getBoundingClientRect().right).toBeLessThanOrEqual(
      canvas.getByRole('button', { name: 'Join' }).getBoundingClientRect().left,
    )
    await expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(
      card.getBoundingClientRect().right,
    )
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
    await expect(boxOf(canvasElement.querySelector('header')!).height).toBe(32)
  },
})

/**
 * The card is one link, and its buttons work on top of it. A click on empty card space opens the
 * post; a click on the community, Join, "...", the vote arrows, comments, Save or Share does
 * its own thing.
 *
 * @summary the card link and its buttons are all clickable
 */
export const Clickable = meta.story({
  args: { ...text, join },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reached = recordClicks(canvasElement)
    const card = canvas.getByRole('article')
    const { width } = card.getBoundingClientRect()

    // Empty card space: the title link's stretched area.
    const blank = hitAt(card, width - 6, 70)
    await userEvent.click(blank)
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
    // The text preview, which lets clicks through to the link.
    await userEvent.click(hitAt(card, 40, boxOf(card).height - 60))
    await expect(reached.at(-1)).toBe(`link:${base.href}`)

    for (const control of [
      canvas.getByRole('link', { name: 'r/PugLife' }),
      canvas.getByRole('button', { name: 'Join' }),
      canvas.getByRole('button', { name: 'More' }),
      canvas.getByRole('button', { name: /^Upvote/ }),
      canvas.getByRole('button', { name: /^Downvote/ }),
      canvas.getByRole('link', { name: '84 comments' }),
      canvas.getByRole('button', { name: 'Save' }),
      canvas.getByRole('button', { name: 'Share' }),
    ]) {
      control.scrollIntoView({ block: 'center' })
      const rect = control.getBoundingClientRect()
      const hit = control.ownerDocument.elementFromPoint(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      )
      // What the pointer would hit is the control, not the card link over it.
      await expect(control === hit || control.contains(hit)).toBe(true)
      await expectTapArea(control)
    }

    reached.length = 0
    await userEvent.click(canvas.getByRole('button', { name: 'Save' }))
    await userEvent.click(canvas.getByRole('button', { name: 'More' }))
    await userEvent.click(canvas.getByRole('link', { name: '84 comments' }))
    await expect(reached).toEqual(['button:Save', 'button:More', `link:${base.href}`])
  },
})

/**
 * The tab order follows the page: community, Join, "...", the title, the vote arrows, comments,
 * Save and Share. Focus shows a ring around the whole card, and the card fills as it does on
 * hover.
 *
 * @summary the keyboard order and focus ring
 */
export const Keyboard = meta.story({
  args: { ...text, join },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const order = [
      'r/PugLife',
      'Join',
      'More',
      'Our pug learned to open the back door',
      /^Upvote/,
      /^Downvote/,
      '84 comments',
      'Save',
      'Share',
    ]
    for (const name of order) {
      await userEvent.tab()
      const focused = document.activeElement!
      const label = focused.getAttribute('aria-label') ?? focused.textContent ?? ''
      await expect(typeof name === 'string' ? label : name.test(label)).toBe(
        typeof name === 'string' ? name : true,
      )
      if (typeof name === 'string') await expect(label).toBe(name)
    }
    // The title link is not drawn with an outline of its own: the ring goes around the card.
    const link = canvas.getByRole('link', { name: 'Our pug learned to open the back door' })
    link.focus({ focusVisible: true } as FocusOptions)
    await expect(getComputedStyle(link).outlineStyle).toBe('none')
    const ring = getComputedStyle(link, '::after')
    await expect(ring.outlineStyle).toBe('solid')
    await expect(ring.outlineWidth).toBe('2px')
    await expect(ring.outlineColor).toBe(byTheme('rgb(1, 102, 141)', 'rgb(2, 185, 251)'))
    await expect(canvasElement.querySelector('article')).toBeTruthy()
  },
})

/**
 * Wide counts: 4 characters in the vote pill and the comments pill, in a 360px-wide screen
 * (328px of content). The row never wraps or scrolls, and Save drops its label to fit. Its name
 * stays "Save".
 *
 * @summary the action row on a 360px screen
 */
export const At360 = meta.story({
  name: 'At 360px',
  args: {
    ...text,
    commentCount: '9.9K',
    commentLabel: '9.9K comments',
    vote: <VotePost count="9.9K" score={9904} vote="none" />,
  },
  decorators: [
    (Story) => (
      <div className={columns.narrow}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, canvasElement }) => {
    const card = canvasElement.querySelector('article')!
    await expect(boxOf(card).width).toBe(360)
    const footer = card.querySelector('footer')!
    await expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth)
    const items = [...footer.children].map((child) => child.getBoundingClientRect())
    await expect(items).toHaveLength(4)
    // One row: every item has the same top, and the last one ends inside the 16px padding, to the
    // nearest pixel because text widths vary by device font.
    await expect(new Set(items.map((item) => Math.round(item.top))).size).toBe(1)
    await expect(Math.round(items.at(-1)!.right)).toBeLessThanOrEqual(
      card.getBoundingClientRect().right - 16,
    )
    // 12px between the items.
    for (let i = 1; i < items.length; i++) {
      await expect(Math.round(items[i]!.left - items[i - 1]!.right)).toBe(12)
    }
    await expect(getComputedStyle(canvas.getByText('Save')).display).toBe('none')
    await expect(canvas.getByRole('button', { name: 'Save' })).toBeVisible()
    await expect(getComputedStyle(canvas.getByText('Share')).display).not.toBe('none')
  },
})

/**
 * The same row with room to spare: Save keeps its label.
 *
 * @summary the action row with the Save label
 */
export const SaveLabel = meta.story({
  name: 'Save label',
  args: text,
  play: async ({ canvas, canvasElement }) => {
    const footer = canvasElement.querySelector('footer')!
    await expect(getComputedStyle(canvas.getByText('Save')).display).not.toBe('none')
    await expect(footer.scrollWidth).toBeLessThanOrEqual(footer.clientWidth)
    const items = [...footer.children].map((child) => child.getBoundingClientRect())
    await expect(new Set(items.map((item) => Math.round(item.top))).size).toBe(1)
  },
})

const feedProps = { ...slots }

/**
 * Posts stacked as they look in the feed: text, image, video, link and NSFW posts, with a hairline
 * under each.
 *
 * @summary a feed of text, image, video, link and NSFW posts
 */
export const Feed = meta.story({
  render: () => (
    <>
      <PostCard
        {...base}
        {...feedProps}
        kind="text"
        preview={PREVIEW}
        title="Our pug learned to open the back door"
      />
      <PostCard
        {...base}
        {...feedProps}
        commentCount="312"
        commentLabel="312 comments"
        community={{ href: '/r/Aquariums', name: 'Aquariums', src: sampleAvatar(3) }}
        href="/r/Aquariums/comments/def456/jellyfish_at_the_aquarium"
        image={sampleImage('1-1')}
        kind="image"
        postId="def456"
        time="5 hr. ago"
        title="Orange jellyfish at the aquarium, 1:1"
      />
      <PostCard
        {...base}
        {...feedProps}
        community={{ href: '/r/DogTraining', name: 'DogTraining', src: sampleAvatar(2) }}
        href="/r/DogTraining/comments/ghi789/crate_training_schedules"
        join={join}
        kind="link"
        postId="ghi789"
        thumbnail={sampleThumbnail(1)}
        time="9 hr. ago"
        title="Crate training schedules, tested over two seasons"
        url="https://example.com/soil/crate-training-schedules"
      />
      <PostCard
        {...base}
        {...feedProps}
        community={{ href: '/r/DogTraining', name: 'DogTraining' }}
        href="/r/DogTraining/comments/jkl012/where_to_buy_puppy_food"
        kind="link"
        postId="jkl012"
        time="1 day ago"
        title="Where do you buy puppy food in bulk?"
        url="https://example.com/shop/puppy-food"
      />
      <PostCard
        {...base}
        {...feedProps}
        community={{ href: '/r/DogTraining', name: 'DogTraining', src: sampleAvatar(2) }}
        href="/r/DogTraining/comments/pqr678/black_puppy"
        image={sampleImage('3-4')}
        kind="image"
        postId="pqr678"
        time="6 hr. ago"
        title="Black puppy, 3:4"
      />
      <PostCard
        {...base}
        {...feedProps}
        community={{ href: '/r/FjordViews', name: 'FjordViews', src: sampleAvatar(4) }}
        href="/r/FjordViews/comments/stu901/fjord_from_a_cliff"
        image={sampleImage('16-9')}
        kind="image"
        postId="stu901"
        time="7 hr. ago"
        title="Fjord from a cliff, 16:9"
      />
      <PostCard
        {...base}
        {...feedProps}
        community={{ href: '/r/WinterWaterfalls', name: 'WinterWaterfalls', src: sampleAvatar(4) }}
        href="/r/WinterWaterfalls/comments/vwx234/frozen_waterfall"
        kind="video"
        postId="vwx234"
        time="8 hr. ago"
        title="Frozen waterfall, 9:16"
        video={{ height: 16, player: <SampleVideo ratio="9-16" />, width: 9 }}
      />
      <PostCard
        {...base}
        {...feedProps}
        community={{ href: '/r/Aquariums', name: 'Aquariums', src: sampleAvatar(3) }}
        gate
        href="/r/Aquariums/comments/yza567/nsfw_jellyfish"
        image={sampleImage('2-3')}
        kind="image"
        nsfw
        postId="yza567"
        time="10 hr. ago"
        title="Orange jellyfish, 2:3, behind the NSFW blur"
      />
      <PostCard
        {...base}
        {...feedProps}
        community={{ href: '/r/BlanketForts', name: 'BlanketForts', src: sampleAvatar(1) }}
        href="/r/BlanketForts/comments/mno345/blanket_fort"
        kind="text"
        nsfw
        postId="mno345"
        preview="A short note about the blanket fort and the dog who claimed it first."
        time="2 days ago"
        title="The blanket fort is finished, after four years of waiting"
      />
    </>
  ),
  play: async ({ canvasElement }) => {
    const cards = canvasElement.querySelectorAll('article')
    await expect(cards).toHaveLength(9)
    // Each hairline sits 4px under its card, and the next card starts 4px below it.
    for (let i = 1; i < cards.length; i++) {
      const above = cards[i - 1]!.getBoundingClientRect()
      const below = cards[i]!.getBoundingClientRect()
      await expect(Math.round(below.top - above.bottom)).toBe(9)
    }
  },
})

/** The card's box height in pixels for a ratio, on a phone and on a desktop (358px and 588px of content). */
const BOX_HEIGHTS: Record<RatioKey, [phone: number, desktop: number]> = {
  '9-16': [540, 540],
  '2-3': [537, 540],
  '3-4': [477, 540],
  '4-5': [448, 540],
  '1-1': [358, 540],
  '4-3': [269, 441],
  '3-2': [239, 392],
  '16-9': [220, 331],
  '21-9': [220, 252],
  '1-3': [540, 540],
  '4-1': [220, 220],
}

/** Ratios whose picture does not fill its box, so the box shows bars beside or above it. */
const WITH_BARS: Record<'phone' | 'desktop', RatioKey[]> = {
  phone: ['9-16', '16-9', '21-9', '1-3', '4-1'],
  desktop: ['9-16', '2-3', '3-4', '4-5', '1-1', '1-3', '4-1'],
}

/** The community each sample's subject belongs to. */
const COMMUNITIES: Record<string, { name: string; src?: string }> = {
  'Pug in a blanket': { name: 'PugLife', src: sampleAvatar(1) },
  'Orange jellyfish': { name: 'Aquariums', src: sampleAvatar(3) },
  'Black puppy': { name: 'DogTraining', src: sampleAvatar(2) },
  'Fjord from a cliff': { name: 'FjordViews', src: sampleAvatar(4) },
  'Frozen waterfall': { name: 'WinterWaterfalls', src: sampleAvatar(4) },
  'Bumblebee on flowers': { name: 'Bumblebees' },
}

function ratioCards(kind: 'image' | 'video') {
  return RATIOS.map((ratio) => {
    const title =
      kind === 'image' ? `${ratio.subject}, ${ratio.label}` : `${ratio.video}, ${ratio.label}`
    const subject = kind === 'image' ? ratio.subject : ratio.video
    const { name, src } = COMMUNITIES[subject]!
    const common = {
      ...base,
      community: { href: `/r/${name}`, name, src },
      href: `/r/PugLife/comments/ratio${kind}${ratio.key}/${ratio.key}`,
      postId: `ratio${kind}${ratio.key}`,
      title,
    }
    return kind === 'image' ? (
      <PostCard key={ratio.key} {...common} image={sampleImage(ratio.key)} kind="image" />
    ) : (
      <PostCard
        key={ratio.key}
        {...common}
        kind="video"
        video={{
          height: ratio.height,
          player: <SampleVideo ratio={ratio.key} />,
          width: ratio.width,
        }}
      />
    )
  })
}

/** The box of each card in a ratio column, with the media inside it. */
function boxes(canvasElement: HTMLElement) {
  return [...canvasElement.querySelectorAll('article')].map((card, index) => {
    const ratio = RATIOS[index]!
    const media = card.querySelector('video') ?? card.querySelector('img:not([alt=""])')!
    const box = (
      card.querySelector('video') ? media.parentElement!.parentElement! : media.parentElement!
    ) as HTMLElement
    return { backdrop: card.querySelector('img[aria-hidden="true"]'), box, media, ratio }
  })
}

/**
 * Photos in eleven shapes, from 9:16 to 4:1, each in its own card. The box is as high as the
 * photo's shape asks, between 220px and 540px. Where the photo doesn't fill the box, a blurred
 * copy of it fills the rest.
 *
 * @summary image posts in every aspect ratio
 */
export const ImageRatios = meta.story({
  name: 'Image ratios',
  render: () => <>{ratioCards('image')}</>,
  play: async ({ canvasElement }) => {
    const wide = isWide()
    const width = wide ? 588 : window.innerWidth - 32
    const barred = WITH_BARS[wide ? 'desktop' : 'phone']
    for (const { backdrop, box, media, ratio } of boxes(canvasElement)) {
      const [phone, desktop] = BOX_HEIGHTS[ratio.key]
      const rect = box.getBoundingClientRect()
      await expect(Math.round(rect.width)).toBe(width)
      await expect(Math.abs(rect.height - (wide ? desktop : phone))).toBeLessThanOrEqual(1)
      await expect(getComputedStyle(box).borderRadius).toBe('16px')
      // Nothing is cropped, and the blurred copy is there for every image.
      await expect(getComputedStyle(media).objectFit).toBe('contain')
      await expect(backdrop).not.toBeNull()
      await expect(getComputedStyle(backdrop!).objectFit).toBe('cover')
      // Bars show exactly when the box's shape differs from the photo's.
      const boxShape = rect.width / rect.height
      const photoShape = ratio.width / ratio.height
      await expect(Math.abs(boxShape - photoShape) > 0.02).toBe(barred.includes(ratio.key))
    }
  },
})

/**
 * Videos in the same eleven shapes. The box follows the same rules, on black, with no blurred
 * copy. The player comes in as a slot and sits above the card's link, so a click on it plays the
 * video and doesn't open the post.
 *
 * @summary video posts in every aspect ratio
 */
export const VideoRatios = meta.story({
  name: 'Video ratios',
  render: () => <>{ratioCards('video')}</>,
  play: async ({ canvasElement, userEvent }) => {
    const wide = isWide()
    const width = wide ? 588 : window.innerWidth - 32
    const reached = recordClicks(canvasElement)
    for (const { backdrop, box, media, ratio } of boxes(canvasElement)) {
      const [phone, desktop] = BOX_HEIGHTS[ratio.key]
      const rect = box.getBoundingClientRect()
      await expect(Math.round(rect.width)).toBe(width)
      await expect(Math.abs(rect.height - (wide ? desktop : phone))).toBeLessThanOrEqual(1)
      await expect(getComputedStyle(box).borderRadius).toBe('16px')
      await expect(getComputedStyle(box).backgroundColor).toBe('rgb(0, 0, 0)')
      await expect(getComputedStyle(media).objectFit).toBe('contain')
      await expect(backdrop).toBeNull()
      // The player is the topmost thing in the box, above the card's link.
      media.scrollIntoView({ block: 'center' })
      const { left, top, width: w, height: h } = media.getBoundingClientRect()
      const hit = document.elementFromPoint(left + w / 2, top + h / 2)
      await expect(hit === media || media.contains(hit)).toBe(true)
    }
    const first = canvasElement.querySelector('video')!
    await userEvent.click(first)
    await expect(reached.filter((entry) => entry.startsWith('link:'))).toEqual([])
  },
})

type FlairArg = NonNullable<ComponentProps<typeof PostCard>['flair']>

function textFlair(
  text: string,
  backgroundColor: string | null,
  textColor: FlairArg['textColor'],
): FlairArg {
  return { backgroundColor, parts: [{ kind: 'text', text }], textColor }
}

/** A flat stand-in for a community emoji: plain shapes on whole pixels, so it renders the same every run. */
const PUG_EMOJI =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#d2a679"/><rect x="2" y="4" width="4" height="4" fill="#000"/><rect x="10" y="4" width="4" height="4" fill="#000"/><rect x="4" y="10" width="8" height="2" fill="#000"/></svg>',
  )

const QUESTION = textFlair('Question', '#FFF07D', 'dark')

interface PillLook {
  /** The pill's background, as the browser computes it. */
  background: string
  /** The pill's text color, as the browser computes it. */
  color: string
}

/** The pill under the title, and what follows it. */
function flairBoxes(canvasElement: HTMLElement) {
  const title = canvasElement.querySelector('h2')!
  const pill = canvasElement.querySelector<HTMLElement>('p[class*="flair"]')!
  return { next: pill.nextElementSibling!, pill, title }
}

/** reddit.com's pill: 16px high, 6px side padding, 20px corners, 12px/16px 400, one line, in these colors. */
async function expectPill(canvasElement: HTMLElement, look: PillLook) {
  const { pill } = flairBoxes(canvasElement)
  const style = getComputedStyle(pill)
  await expect(boxOf(pill).height).toBe(16)
  await expect(style.paddingLeft).toBe('6px')
  await expect(style.paddingRight).toBe('6px')
  await expect(style.borderRadius).toBe('20px')
  await expect(style.fontSize).toBe('12px')
  await expect(style.lineHeight).toBe('16px')
  await expect(style.fontWeight).toBe('400')
  await expect(style.whiteSpace).toBe('nowrap')
  await expect(style.backgroundColor).toBe(look.background)
  await expect(style.color).toBe(look.color)
}

/** The pill follows the title directly, sits 0px (2px from 768px) under it, and 8px (14px) above what follows. */
async function expectFlairSpacing(canvasElement: HTMLElement) {
  const wide = isWide()
  const { next, pill, title } = flairBoxes(canvasElement)
  await expect(title.nextElementSibling).toBe(pill)
  await expect(gap(title, pill)).toBe(wide ? 2 : 0)
  await expect(gap(pill, next)).toBe(wide ? 14 : 8)
}

/** A click on the pill reaches the title's link, which covers the card. */
async function expectPillOpensPost(canvasElement: HTMLElement) {
  const { pill, title } = flairBoxes(canvasElement)
  pill.scrollIntoView({ block: 'center' })
  const { height, left, top, width } = pill.getBoundingClientRect()
  const hit = document.elementFromPoint(left + width / 2, top + height / 2)!
  await expect(hit.closest('a')).toBe(title.querySelector('a'))
}

/** Read in the play function, because the theme is known only once the story runs. */
function grayPill(): PillLook {
  return {
    background: byTheme('rgb(228, 228, 228)', 'rgb(48, 48, 48)'),
    color: byTheme('rgb(0, 0, 0)', 'rgb(255, 255, 255)'),
  }
}

/**
 * A flair with its own color and dark text, as a pill under the title. The color is the same in
 * both themes.
 *
 * @summary a text post with a yellow flair
 */
export const FlairColored = meta.story({
  name: 'Flair, own color',
  args: { ...text, flair: QUESTION },
  play: async ({ canvasElement }) => {
    await expectPill(canvasElement, {
      background: 'rgb(255, 240, 125)',
      color: 'rgb(0, 0, 0)',
    })
    await expect(flairBoxes(canvasElement).pill.textContent).toBe('Question')
    await expectFlairSpacing(canvasElement)
    await expectPillOpensPost(canvasElement)
    await expectCardLook(canvasElement, 'post-card-flair-colored')
  },
})

/**
 * A flair with no color: gray, with black text in light and white in dark.
 *
 * @summary a text post with a flair the community gave no color
 */
export const FlairNoColor = meta.story({
  name: 'Flair, no color',
  args: { ...text, flair: textFlair('Discussion', null, 'light') },
  play: async ({ canvasElement }) => {
    await expectPill(canvasElement, grayPill())
    await expect(flairBoxes(canvasElement).pill.style.backgroundColor).toBe('')
    await expectFlairSpacing(canvasElement)
    await expectCardLook(canvasElement, 'post-card-flair-no-color')
  },
})

/**
 * A flair on a dark color, with white text.
 *
 * @summary a text post with a blue flair and light text
 */
export const FlairLightText = meta.story({
  name: 'Flair, light text',
  args: { ...text, flair: textFlair('Plant ID', '#0079D3', 'light') },
  play: async ({ canvasElement }) => {
    await expectPill(canvasElement, {
      background: 'rgb(0, 121, 211)',
      color: 'rgb(255, 255, 255)',
    })
    await expectFlairSpacing(canvasElement)
    await expectCardLook(canvasElement, 'post-card-flair-light-text')
  },
})

/**
 * A flair with a community emoji: 16px square, inside the 16px pill.
 *
 * @summary a text post with a flair that has an emoji
 */
export const FlairEmoji = meta.story({
  name: 'Flair, emoji',
  args: {
    ...text,
    flair: {
      backgroundColor: null,
      parts: [
        { kind: 'emoji', name: 'pug', src: PUG_EMOJI },
        { kind: 'text', text: ' Pug owners' },
      ],
      textColor: 'light',
    },
  },
  play: async ({ canvasElement }) => {
    await expectPill(canvasElement, grayPill())
    const { pill } = flairBoxes(canvasElement)
    const emoji = pill.querySelector('img')!
    await expect(emoji.getAttribute('alt')).toBe(':pug:')
    await expect(boxOf(emoji)).toEqual({ width: 16, height: 16 })
    await expect(getComputedStyle(emoji).objectFit).toBe('contain')
    const inner = emoji.getBoundingClientRect()
    const outer = pill.getBoundingClientRect()
    await expect(inner.top).toBeGreaterThanOrEqual(outer.top)
    await expect(inner.bottom).toBeLessThanOrEqual(outer.bottom)
    await expect(inner.left).toBeGreaterThanOrEqual(outer.left)
    await expect(inner.right).toBeLessThanOrEqual(outer.right)
    await expect(boxOf(pill).height).toBe(16)
    await expectFlairSpacing(canvasElement)
    await expectCardLook(canvasElement, 'post-card-flair-emoji')
  },
})

/**
 * A long flair in the 360px column: one line, cut with an ellipsis by the style. The full text
 * stays in the page.
 *
 * @summary a flair too long for the card, cut with an ellipsis
 */
export const FlairLong = meta.story({
  name: 'Flair, long text',
  args: {
    ...text,
    flair: textFlair(
      'Identification help needed for a houseplant that is not in any of the usual guides',
      '#FFF07D',
      'dark',
    ),
  },
  decorators: [
    (Story) => (
      <div className={columns.narrow}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('article')!
    const { pill } = flairBoxes(canvasElement)
    await expect(getComputedStyle(pill).textOverflow).toBe('ellipsis')
    await expect(getComputedStyle(pill).overflow).toBe('hidden')
    await expect(pill.scrollWidth).toBeGreaterThan(pill.clientWidth)
    await expect(boxOf(pill).height).toBe(16)
    await expect(pill.textContent).toContain('not in any of the usual guides')
    await expect(Math.round(pill.getBoundingClientRect().right)).toBeLessThanOrEqual(
      card.getBoundingClientRect().right - 16,
    )
    await expectFlairSpacing(canvasElement)
    await expectCardLook(canvasElement, 'post-card-flair-long')
  },
})

/**
 * A flair on an image post: between the title and the picture.
 *
 * @summary an image post with a flair
 */
export const FlairImage = meta.story({
  name: 'Flair, image post',
  args: { flair: QUESTION, image: sampleImage('4-3'), kind: 'image' },
  play: async ({ canvasElement }) => {
    await expectPill(canvasElement, {
      background: 'rgb(255, 240, 125)',
      color: 'rgb(0, 0, 0)',
    })
    await expect(flairBoxes(canvasElement).next.className).toContain('media')
    await expectFlairSpacing(canvasElement)
    await expectPillOpensPost(canvasElement)
    await expectCardLook(canvasElement, 'post-card-flair-image')
  },
})

/**
 * A flair on a link post: under the title, above the address, inside the text column.
 *
 * @summary a link post with a flair
 */
export const FlairLink = meta.story({
  name: 'Flair, link post',
  args: {
    flair: QUESTION,
    kind: 'link',
    thumbnail: sampleThumbnail(1),
    thumbnailBlurred: sampleThumbnailBlurred(1),
    title: 'A field guide to choosing a first dog and what to ask a breeder',
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  play: async ({ canvasElement }) => {
    await expectPill(canvasElement, {
      background: 'rgb(255, 240, 125)',
      color: 'rgb(0, 0, 0)',
    })
    await expect(flairBoxes(canvasElement).next.className).toContain('url')
    await expectFlairSpacing(canvasElement)
    await expectPillOpensPost(canvasElement)
    await expectCardLook(canvasElement, 'post-card-flair-link')
  },
})

/**
 * A flair on a video post.
 *
 * @summary a video post with a flair
 */
export const FlairVideo = meta.story({
  name: 'Flair, video post',
  args: {
    flair: QUESTION,
    kind: 'video',
    video: { ...sampleVideo('16-9'), player: <SampleVideo ratio="16-9" /> },
  },
  play: async ({ canvasElement }) => {
    await expectPill(canvasElement, {
      background: 'rgb(255, 240, 125)',
      color: 'rgb(0, 0, 0)',
    })
    await expect(flairBoxes(canvasElement).next.className).toContain('media')
    await expectFlairSpacing(canvasElement)
  },
})

/**
 * A flair on an NSFW post behind the gate: after the NSFW mark and the title, above the cover.
 *
 * @summary a gated image post with a flair
 */
export const FlairNsfw = meta.story({
  name: 'Flair, NSFW post',
  args: {
    flair: QUESTION,
    gate: true,
    image: sampleImage('4-3'),
    kind: 'image',
    nsfw: true,
  },
  play: async ({ canvas, canvasElement }) => {
    await expectPill(canvasElement, {
      background: 'rgb(255, 240, 125)',
      color: 'rgb(0, 0, 0)',
    })
    await expect(canvasElement.querySelector('details')!.open).toBe(false)
    await expect(canvas.getByText('View NSFW content')).toBeVisible()
    await expectFlairSpacing(canvasElement)
    await expectPillOpensPost(canvasElement)
    await expectCardLook(canvasElement, 'post-card-flair-nsfw')
  },
})

const REMOVED_HREF = '/r/PugLife/comments/gone1/our_pug_learned_to_open_the_back_door'

/**
 * A removed or deleted post keeps its header, title, flair and action row. The notice is a 56px
 * gray box with a trash can in place of the content, 4px (8px) under the title, or 8px (14px) under a flair, and
 * 8px above the action row. A click on it opens the post, and nothing of the content is in the
 * page.
 */
async function expectNotice(
  canvas: ReturnType<typeof within>,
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

/**
 * A text post the author deleted: the preview is gone and a gray "Post deleted" box is in its place.
 *
 * @summary a deleted text post
 */
export const DeletedText = meta.story({
  args: { ...text, href: REMOVED_HREF, removal: 'deleted' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.textContent).not.toContain('pressed the lever')
    await expectNotice(canvas, canvasElement, 'Post deleted', false)
    await expectCardLook(canvasElement, 'post-card-deleted-text')
  },
})

/**
 * A text post a moderator removed: "Post removed" where the preview was.
 *
 * @summary a removed text post
 */
export const RemovedText = meta.story({
  args: { ...text, href: REMOVED_HREF, removal: 'removed' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.textContent).not.toContain('pressed the lever')
    await expectNotice(canvas, canvasElement, 'Post removed', false)
    await expectCardLook(canvasElement, 'post-card-removed-text')
  },
})

/**
 * A removed picture post: the picture and the box that held its shape are gone, so the notice is
 * 56px high whatever the picture's shape was.
 *
 * @summary a removed image post
 */
export const RemovedImage = meta.story({
  args: { href: REMOVED_HREF, image: sampleImage('4-3'), kind: 'image', removal: 'removed' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByAltText(sampleImage('4-3').alt)).toBeNull()
    await expectNotice(canvas, canvasElement, 'Post removed', false)
    await expectCardLook(canvasElement, 'post-card-removed-image')
  },
})

/**
 * A deleted link post with a flair: the address and the thumbnail are gone, and the notice
 * follows the flair at the full width of the card.
 *
 * @summary a deleted link post with a flair
 */
export const DeletedLinkWithFlair = meta.story({
  args: {
    flair: QUESTION,
    href: REMOVED_HREF,
    kind: 'link',
    removal: 'deleted',
    thumbnail: sampleThumbnail(1),
    thumbnailBlurred: sampleThumbnailBlurred(1),
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('a[target="_blank"]')).toBeNull()
    await expect(canvasElement.textContent).not.toContain('example.com')
    await expectNotice(canvas, canvasElement, 'Post deleted', true)
    await expectCardLook(canvasElement, 'post-card-deleted-link-with-flair')
  },
})

/**
 * A removed post that is NSFW and a spoiler, with `gate` on: the tags stay, and no cover or
 * "View" button is drawn.
 *
 * @summary a removed NSFW and spoiler post behind no cover
 */
export const RemovedNsfwSpoiler = meta.story({
  args: {
    gate: true,
    href: REMOVED_HREF,
    image: sampleImage('4-3'),
    kind: 'image',
    nsfw: true,
    removal: 'removed',
    spoiler: true,
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByText('NSFW')).toBeVisible()
    await expect(canvas.getByText('Spoiler')).toBeVisible()
    await expect(canvasElement.querySelector('summary')).toBeNull()
    await expect(canvas.queryByText(/^View /)).toBeNull()
    await expectNotice(canvas, canvasElement, 'Post removed', false)
    await expectCardLook(canvasElement, 'post-card-removed-nsfw-spoiler')
  },
})

const CROSSPOST = {
  comments: '3 comments',
  community: { href: '/r/DogTraining', name: 'DogTraining' },
  dateTime: '2026-12-15T09:00:00.000Z',
  href: '/r/DogTraining/comments/xyz789/our_pug_learned_to_open_the_back_door',
  time: '3 hr. ago',
  title: base.title,
  upvotes: '101 upvotes',
}

const BORDER_LIGHT = /^rgba\(0, 0, 0, 0\.0?9\d*\)$/
const BORDER_DARK = /^rgba\(255, 255, 255, 0\.0?9\d*\)$/

/**
 * Leaves the card as the owner sees it at rest: nothing focused, and the real mouse off the card,
 * so no focus ring or hover fill is left behind.
 */
async function atRest(canvasElement: HTMLElement) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  if ('__vitest_browser__' in globalThis && matchMedia('(hover: hover)').matches) {
    const { userEvent } = await import('vitest/browser')
    const card = canvasElement.querySelector('article')!
    card.scrollIntoView({ block: 'start' })
    const { bottom, right } = card.getBoundingClientRect()
    // Beside the card on a wide screen, or under it on a phone: a point outside it at either size.
    const spot =
      right < window.innerWidth - 8
        ? { x: window.innerWidth - 4, y: 4 }
        : { x: 4, y: window.innerHeight - 4 }
    await expect(spot.y > bottom || spot.x > right).toBe(true)
    await userEvent.hover(document.documentElement, { position: spot })
    await expect(card.matches(':hover')).toBe(false)
  }
}

/** What a crosspost's box must measure, whatever it holds: its edge, its first line, its title, and its footer. */
async function expectCrossBox(canvas: ReturnType<typeof within>, canvasElement: HTMLElement) {
  const wide = isWide()
  const card = canvas.getByRole('article')
  const header = card.querySelector('header')!
  const box = canvas.getByRole('group', { name: 'Original post' })
  const boxRect = box.getBoundingClientRect()
  const line = box.querySelector('p')!
  const community = canvas.getByRole('link', { name: 'r/DogTraining' })
  const time = box.querySelector('time')!
  const title = box.querySelector('h2, h3')!
  const stats = box.lastElementChild!
  const parts = stats.querySelectorAll('span')
  const pills = canvasElement.querySelector('footer button')!

  // The box: the content width, 4 under the header, a 1px edge, 16px corners, no fill, the pills 8 under it.
  await expect(Math.round(boxRect.width)).toBe(boxOf(card).width - 32)
  await expect(gap(header, box)).toBe(4)
  const style = getComputedStyle(box)
  await expect(style.borderTopWidth).toBe('1px')
  await expect(style.borderTopColor).toMatch(byTheme(BORDER_LIGHT, BORDER_DARK))
  await expect(style.borderRadius).toBe('16px')
  await expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
  await expect(gap(box, pills)).toBe(8)

  // The first line: 16 under the box's top edge, 12 in, no picture, name and time 12px/16px.
  await expect(Math.round(line.getBoundingClientRect().top - boxRect.top)).toBe(16)
  await expect(Math.round(line.getBoundingClientRect().left - boxRect.left)).toBe(12)
  await expect(boxOf(line).height).toBe(16)
  await expect(community.querySelector('img, svg')).toBeNull()
  await expect(getComputedStyle(community).fontSize).toBe('12px')
  await expect(getComputedStyle(community).fontWeight).toBe('600')
  await expect(getComputedStyle(community).color).toBe(
    byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'),
  )
  await expect(getComputedStyle(time).color).toBe(
    byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
  )
  await expect(getComputedStyle(time).fontSize).toBe('12px')
  await expect(getComputedStyle(time).lineHeight).toBe('16px')
  await expect(time.textContent).toBe('3 hr. ago')
  await expect(line.textContent).toBe('r/DogTraining•3 hr. ago')

  // On a touch screen the name's tap area reaches up to the box's top edge, 10px above the name.
  if (isCoarsePointer()) {
    const name = community.getBoundingClientRect()
    const x = name.left + Math.min(name.width, 40) / 2
    await expect(document.elementFromPoint(x, name.top - 10)).toBe(community)
    await expect(document.elementFromPoint(x, boxRect.top + 2)).toBe(community)
    await expect(document.elementFromPoint(x, boxRect.top - 2)).not.toBe(community)
  }

  // The title: 2 under the line, the post title size, 600, in the main text color.
  await expect(gap(line, title)).toBe(2)
  await expect(getComputedStyle(title).fontSize).toBe(wide ? '18px' : '16px')
  await expect(getComputedStyle(title).fontWeight).toBe('600')
  await expect(getComputedStyle(title.querySelector('a')!).color).toBe(
    byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
  )

  // The footer: 48 high with the bottom border, centered, 12px/16px quiet text, 12 in, a dot between.
  await expect(stats.textContent).toBe('101 upvotes·3 comments')
  await expect(boxOf(stats).height).toBe(47)
  await expect(Math.round(boxRect.bottom - stats.getBoundingClientRect().bottom)).toBe(1)
  await expect(Math.round(parts[0]!.getBoundingClientRect().left - boxRect.left)).toBe(12)
  await expect(getComputedStyle(stats).color).toBe(
    byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
  )
  await expect(getComputedStyle(stats).fontSize).toBe('12px')
  await expect(getComputedStyle(stats).fontWeight).toBe('400')
  await expect(getComputedStyle(stats).lineHeight).toBe('16px')
  await expect(
    Math.round(parts[1]!.getBoundingClientRect().left - parts[0]!.getBoundingClientRect().right),
  ).toBe(8)
  await expect(
    Math.round(parts[2]!.getBoundingClientRect().left - parts[1]!.getBoundingClientRect().right),
  ).toBe(8)
  const middle = Math.round(
    (stats.getBoundingClientRect().top + stats.getBoundingClientRect().bottom) / 2,
  )
  await expect(
    Math.abs(
      middle -
        Math.round(
          (parts[0]!.getBoundingClientRect().top + parts[0]!.getBoundingClientRect().bottom) / 2,
        ),
    ),
  ).toBeLessThanOrEqual(1)
  return { box, boxRect, card, community, line, stats, title }
}

/** Clicks the community, the original's title, and the card, and says where each went. */
async function expectCrossLinks(
  canvasElement: HTMLElement,
  userEvent: { click: (element: Element) => Promise<void> },
  box: Element,
  card: Element,
  cardHref: string,
) {
  const reached = recordClicks(canvasElement)
  const community = box.querySelector('p a')!
  const title = box.querySelector('h2 a, h3 a')!
  await expect(community.getAttribute('href')).toBe(CROSSPOST.community.href)
  await expect(title.getAttribute('href')).toBe(CROSSPOST.href)
  await userEvent.click(community)
  await expect(reached.at(-1)).toBe(`link:${CROSSPOST.community.href}`)
  await userEvent.click(title)
  await expect(reached.at(-1)).toBe(`link:${CROSSPOST.href}`)
  // A click on the box's counts, or anywhere else on the card, opens the shared post.
  const stats = box.lastElementChild!
  await userEvent.click(hitOnPicture(stats))
  await expect(reached.at(-1)).toBe(`link:${cardHref}`)
  await userEvent.click(hitAt(card, card.getBoundingClientRect().width - 6, 40))
  await expect(reached.at(-1)).toBe(`link:${cardHref}`)
}

/**
 * A picture post that shares another post with the same title. The title is drawn once, in the
 * box, as the card's only heading. The picture covers the box's side borders and has square
 * corners, and the card's link still opens the shared post.
 *
 * @summary a shared picture post in a box that shows the original
 */
export const CrosspostImage = meta.story({
  args: { crosspost: CROSSPOST, image: sampleImage('4-3'), kind: 'image' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { box, boxRect, card, title } = await expectCrossBox(canvas, canvasElement)
    const media = canvasElement.querySelector('img[alt]:not([alt=""])')!.parentElement!
    const mediaRect = media.getBoundingClientRect()
    // The picture's box: the outer width, over both side borders, square, with no edge line, 12 under the title.
    await expect(mediaRect.left).toBe(boxRect.left)
    await expect(mediaRect.right).toBe(boxRect.right)
    await expect(getComputedStyle(media).borderRadius).toBe('0px')
    await expect(getComputedStyle(media, '::after').display).toBe('none')
    await expect(getComputedStyle(media).overflow).toBe('hidden')
    await expect(gap(title, media)).toBe(12)
    await expect(Math.abs(mediaRect.height - (boxRect.width * 3) / 4)).toBeLessThanOrEqual(1)
    await expect(getComputedStyle(media.querySelector('img[aria-hidden]')!).filter).toBe(
      'blur(12px)',
    )
    // The footer follows the picture directly.
    await expect(gap(media, box.lastElementChild!)).toBe(0)
    // One heading, in the box; the shared post's link is there, named by its title, and hidden.
    await expect(canvas.getAllByRole('heading')).toHaveLength(1)
    await expect(canvas.getByRole('heading', { level: 2 }).closest('[role="group"]')).toBe(box)
    await expect(card.getAttribute('aria-labelledby')).toBe(`post-title-${base.postId}`)
    await expect(canvas.getByRole('article', { name: base.title })).toBe(card)
    const hit = hitOnPicture(canvasElement.querySelector('img[alt]:not([alt=""])')!)
    await expect(hit.closest('a')?.getAttribute('href')).toBe(base.href)
    // Tab order: "...", the shared post's link (its title hidden), the community, the original's title, the vote.
    canvas.getByRole('button', { name: 'More' }).focus()
    const hidden = card.querySelector(`a[id="post-title-${base.postId}"]`)!
    await userEvent.tab()
    await expect(document.activeElement).toBe(hidden)
    await expect(getComputedStyle(hidden).outlineStyle).toBe('none')
    await expect(getComputedStyle(hidden, '::after').outlineStyle).toBe('solid')
    await expect(getComputedStyle(hidden, '::after').outlineWidth).toBe('2px')
    await expect(getComputedStyle(hidden, '::after').outlineColor).toBe(
      byTheme('rgb(1, 102, 141)', 'rgb(2, 185, 251)'),
    )
    await userEvent.tab()
    await expect(document.activeElement).toBe(canvas.getByRole('link', { name: 'r/DogTraining' }))
    await userEvent.tab()
    await expect(document.activeElement).toBe(title.querySelector('a'))
    await userEvent.tab()
    await expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Upvote/)
    await expectCrossLinks(canvasElement, userEvent, box, card, base.href)
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-crosspost-image')
  },
})

/**
 * A shared post with a title of its own: it stays above the box as the heading, and the
 * original's title is a lower heading in the box.
 *
 * @summary a shared post whose title differs from the original's
 */
export const CrosspostOwnTitle = meta.story({
  args: {
    crosspost: { ...CROSSPOST, title: 'Pug opens the back door, again' },
    image: sampleImage('4-3'),
    kind: 'image',
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wide = isWide()
    const card = canvas.getByRole('article', { name: base.title })
    const own = canvas.getByRole('heading', { level: 2, name: base.title })
    const box = canvas.getByRole('group', { name: 'Original post' })
    const original = canvas.getByRole('heading', {
      level: 3,
      name: 'Pug opens the back door, again',
    })
    await expect(canvas.getAllByRole('heading')).toHaveLength(2)
    await expect(box.contains(original)).toBe(true)
    await expect(box.contains(own)).toBe(false)
    // The shared title is where a normal card puts it: 4 under the header, and the box 4 (8 from 768px) under it.
    await expect(gap(card.querySelector('header')!, own)).toBe(4)
    await expect(gap(own, box)).toBe(wide ? 8 : 4)
    await expect(getComputedStyle(own).fontSize).toBe(wide ? '18px' : '16px')
    await expect(Math.round(box.getBoundingClientRect().width)).toBe(boxOf(card).width - 32)
    const reached = recordClicks(canvasElement)
    await userEvent.click(own.querySelector('a')!)
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
    await userEvent.click(original.querySelector('a')!)
    await expect(reached.at(-1)).toBe(`link:${CROSSPOST.href}`)
    await userEvent.click(hitOnPicture(canvasElement.querySelector('img[alt]:not([alt=""])')!))
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-crosspost-own-title')
  },
})

/**
 * A shared text post: the preview sits 12 in from the box's edge, under the original's title.
 *
 * @summary a shared text post in the box
 */
export const CrosspostText = meta.story({
  args: { crosspost: CROSSPOST, ...text },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { box, boxRect, card, stats, title } = await expectCrossBox(canvas, canvasElement)
    const preview = [...box.querySelectorAll('p')].find((p) =>
      p.textContent?.startsWith(PREVIEW.slice(0, 30)),
    )!
    await expect(Math.round(preview.getBoundingClientRect().left - boxRect.left)).toBe(12)
    await expect(Math.round(boxRect.right - preview.getBoundingClientRect().right)).toBe(12)
    await expect(gap(title, preview)).toBe(12)
    await expect(gap(preview, stats)).toBe(8)
    await expect(getComputedStyle(preview).color).toBe(
      byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'),
    )
    await expect(boxOf(preview).height).toBe(isWide() ? 124 : 64)
    await expectCrossLinks(canvasElement, userEvent, box, card, base.href)
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-crosspost-text')
  },
})

/**
 * A shared link post: the address and the thumbnail sit in the box, 12 in, under the original's title.
 *
 * @summary a shared link post in the box
 */
export const CrosspostLink = meta.story({
  args: {
    crosspost: CROSSPOST,
    kind: 'link',
    thumbnail: sampleThumbnail(1),
    thumbnailBlurred: sampleThumbnailBlurred(1),
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const wide = isWide()
    const { box, boxRect, card, stats, title } = await expectCrossBox(canvas, canvasElement)
    const address = canvas.getByRole('link', { name: /^https:\/\/example\.com/ })
    const thumbnail = canvasElement.querySelector('a[tabindex="-1"]')!
    const thumbRect = thumbnail.getBoundingClientRect()
    await expect(box.contains(address)).toBe(true)
    await expect(Math.round(address.getBoundingClientRect().left - boxRect.left)).toBe(12)
    await expect(Math.round(boxRect.right - thumbRect.right)).toBe(12)
    await expect(boxOf(thumbnail)).toEqual(
      wide ? { width: 130, height: 100 } : { width: 114, height: 88 },
    )
    await expect(gap(title, thumbnail)).toBe(12)
    await expect(gap(thumbnail, stats)).toBe(8)
    await expect(getComputedStyle(address).color).toBe(
      byTheme('rgb(17, 91, 202)', 'rgb(100, 142, 252)'),
    )
    await expect(canvas.getAllByRole('heading')).toHaveLength(1)
    await expectCrossLinks(canvasElement, userEvent, box, card, base.href)
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-crosspost-link')
  },
})

/**
 * A shared video post: the player fills the picture box, which covers the box's side borders.
 *
 * @summary a shared video post in the box
 */
export const CrosspostVideo = meta.story({
  args: {
    crosspost: CROSSPOST,
    kind: 'video',
    video: { ...sampleVideo('16-9'), player: <SampleVideo ratio="16-9" /> },
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { box, boxRect, card, stats, title } = await expectCrossBox(canvas, canvasElement)
    const video = canvasElement.querySelector('video')!
    let media: Element = video
    while (media.parentElement !== box) media = media.parentElement!
    const mediaRect = media.getBoundingClientRect()
    await expect(mediaRect.left).toBe(boxRect.left)
    await expect(mediaRect.right).toBe(boxRect.right)
    await expect(getComputedStyle(media).borderRadius).toBe('0px')
    await expect(getComputedStyle(media, '::after').display).toBe('none')
    await expect(gap(title, media)).toBe(12)
    await expect(gap(media, stats)).toBe(0)
    await expect(
      Math.abs(mediaRect.height - Math.max(220, (boxRect.width * 9) / 16)),
    ).toBeLessThanOrEqual(1)
    // The player is above the card's link: pressing it never opens the post.
    await expect(hitOnPicture(media).closest('video, iframe, [class*="player"]')).not.toBeNull()
    await expectCrossLinks(canvasElement, userEvent, box, card, base.href)
    await atRest(canvasElement)
  },
})

/**
 * A shared NSFW picture behind its cover: the cover fills the box's media area with square
 * corners, and the button reveals the picture without opening either post.
 *
 * @summary a shared NSFW picture behind a cover
 */
export const CrosspostNsfw = meta.story({
  args: {
    crosspost: CROSSPOST,
    gate: true,
    image: { ...sampleImage('4-3'), src: bust(sampleImage('4-3').src, 'cross-nsfw') },
    kind: 'image',
    nsfw: true,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const gateElement = canvasElement.querySelector('details')!
    const summary = gateElement.querySelector('summary')!
    const box = canvas.getByRole('group', { name: 'Original post' })
    const media = gateElement.parentElement!
    const boxRect = box.getBoundingClientRect()
    await expect(gateElement.open).toBe(false)
    await expect(media.getBoundingClientRect().left).toBe(boxRect.left)
    await expect(media.getBoundingClientRect().right).toBe(boxRect.right)
    await expect(getComputedStyle(media).borderRadius).toBe('0px')
    await expect(boxOf(summary)).toEqual(boxOf(media))
    await expect(canvas.getByText('NSFW')).toBeVisible()
    await expect(canvas.getByText('View NSFW content')).toBeVisible()
    await expect(canvasElement.querySelector('details img')!.getAttribute('src')).toContain(
      'blurred-image-4-3',
    )
    await expect(
      canvasElement
        .querySelector(`img[alt="${ratioOf('4-3').alt}"]`)!
        .checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }),
    ).toBe(false)
    await expectNotRequested(/probe=cross-nsfw/)
    const reached = recordClicks(canvasElement)
    await userEvent.click(canvas.getByText('View NSFW content'))
    await expect(gateElement.open).toBe(true)
    await expect(reached).toEqual([])
    await expect(canvas.getByRole('img', { name: ratioOf('4-3').alt })).toBeVisible()
    await expect(getComputedStyle(media).borderRadius).toBe('0px')
    gateElement.open = false
    await expect(canvas.getByText('View NSFW content')).toBeVisible()
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-crosspost-nsfw')
  },
})

/**
 * A shared text post behind a spoiler cover: the 88px cover sits in the box, 12 in from each
 * side, with square corners. The button reveals the text without opening either post.
 *
 * @summary a shared spoiler text post behind a cover
 */
export const CrosspostSpoilerText = meta.story({
  args: { crosspost: CROSSPOST, gate: true, spoiler: true, ...text },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const box = canvas.getByRole('group', { name: 'Original post' })
    const boxRect = box.getBoundingClientRect()
    const { gate, summary } = await expectCovered(canvasElement, 'View spoiler')
    await expect(box.contains(gate)).toBe(true)
    await expect(boxOf(gate).height).toBe(88)
    await expect(Math.round(gate.getBoundingClientRect().left - boxRect.left)).toBe(12)
    await expect(Math.round(boxRect.right - gate.getBoundingClientRect().right)).toBe(12)
    await expect(getComputedStyle(summary).borderRadius).toBe('0px')
    await expect(canvasElement.innerText).not.toContain(PREVIEW.slice(0, 30))
    await expect(canvas.getByText('Spoiler')).toBeVisible()
    const reached = recordClicks(canvasElement)
    await userEvent.click(summary)
    await expect(gate.open).toBe(true)
    await expect(reached).toEqual([])
    await expect(canvasElement.innerText).toContain(PREVIEW.slice(0, 30))
    gate.open = false
    await expect(canvas.getByText('View spoiler')).toBeVisible()
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-crosspost-spoiler-text')
  },
})

/**
 * A long community name and a long title on a 320px screen: the name is cut with an ellipsis,
 * the time stays whole, the title wraps inside the box, and nothing scrolls sideways.
 *
 * @summary a shared post with long names on a 320px screen
 */
export const CrosspostLongNames = meta.story({
  name: 'Crosspost long names at 320px',
  args: {
    crosspost: {
      ...CROSSPOST,
      community: {
        href: '/r/DogTraining',
        name: 'APugTrainingCommunityWithAVeryLongNameThatKeepsGoing',
      },
      title: LONG_TITLE,
    },
    title: LONG_TITLE,
    ...text,
  },
  decorators: [
    (Story) => (
      <div className={columns.narrowest}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, canvasElement }) => {
    const card = canvas.getByRole('article')
    const box = canvas.getByRole('group', { name: 'Original post' })
    const boxRect = box.getBoundingClientRect()
    const name = box.querySelector('p a span')!
    const time = box.querySelector('time')!
    await expect(boxOf(card).width).toBe(320)
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth)
    await expect(name.scrollWidth).toBeGreaterThan(name.clientWidth)
    await expect(getComputedStyle(name).textOverflow).toBe('ellipsis')
    await expect(boxOf(box.querySelector('p')!).height).toBe(16)
    await expect(
      Math.round(boxRect.right - time.getBoundingClientRect().right),
    ).toBeGreaterThanOrEqual(12)
    await expect(name.getBoundingClientRect().right).toBeLessThanOrEqual(
      time.getBoundingClientRect().left,
    )
    const title = box.querySelector('h2')!
    await expect(boxOf(title).height).toBeGreaterThan(24)
    await expect(title.getBoundingClientRect().right).toBeLessThanOrEqual(boxRect.right - 12)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-crosspost-long-names')
  },
})

/**
 * A shared post with a flair and no title of its own: the pill sits right under the header,
 * with no title to tuck up under, and the box follows it.
 *
 * @summary a shared post with a flair and a hidden shared title
 */
export const CrosspostFlair = meta.story({
  args: { crosspost: CROSSPOST, flair: QUESTION, ...text },
  play: async ({ canvas, canvasElement }) => {
    const wide = isWide()
    const card = canvas.getByRole('article')
    const header = card.querySelector('header')!
    const box = canvas.getByRole('group', { name: 'Original post' })
    const pill = canvas.getByText('Question')
    await expect(canvas.getAllByRole('heading')).toHaveLength(1)
    await expect(box.contains(pill)).toBe(false)
    await expect(gap(header, pill)).toBe(4)
    await expect(boxOf(pill).height).toBe(16)
    await expect(gap(pill, box)).toBe(wide ? 14 : 8)
    await expect(pill.getAttribute('class')).toMatch(/flair/)
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-crosspost-flair')
  },
})

const GALLERY_KEYS = ['3-4', '16-9', '1-1', '4-3'] as const

/** A gallery whose pictures all open `href`, as a card passes it; the first carries a caption. */
function cardGallery(href: string, token?: string) {
  const items: GalleryItem[] = GALLERY_KEYS.map((key, index) => {
    const image = sampleImage(key)
    return {
      ...(index === 0 ? { caption: 'He pressed the lever with his paw.' } : {}),
      href,
      image: {
        alt: image.alt,
        height: image.height,
        src: token ? bust(image.src, `${token}-${key}`) : image.src,
        width: image.width,
      },
      key,
    }
  })
  return {
    blurred: sampleImage('3-4').blurred,
    view: <Gallery items={items} label="Pictures of the pug" />,
  }
}

/** The link on the picture of one slide, counted from 1. */
function slideLink(canvas: ReturnType<typeof within>, slide: number) {
  return canvas.getByRole('group', { name: `${slide} of 4` }).querySelector('a')!
}

/** The gallery's own box inside a card: the element with the strip and the arrows. */
function galleryBox(canvasElement: HTMLElement) {
  return canvasElement.querySelector('[aria-roledescription="slide"]')!.parentElement!
    .parentElement!
}

/**
 * A gallery post. The box is the same width, radius and side padding as a picture's, and a fixed
 * height, whatever the pictures' shapes. Its arrows, dots and caption take clicks; a picture
 * opens the post, and a vertical scroll over it still scrolls the page.
 *
 * @summary a feed post with a picture gallery
 */
export const GalleryPost = meta.story({
  name: 'Gallery',
  args: { gallery: cardGallery(base.href), kind: 'gallery' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reached = recordClicks(canvasElement)
    const card = canvas.getByRole('article')
    const title = canvas.getByRole('heading', { level: 2 })
    const box = galleryBox(canvasElement)
    const holder = box.closest('[class*="galleryBox"]')!
    const rect = box.getBoundingClientRect()

    // Same width and side padding as a picture, a fixed height, one border and the card's radius.
    await expect(Math.round(rect.left)).toBe(Math.round(title.getBoundingClientRect().left))
    await expect(Math.round(rect.width)).toBe(boxOf(card).width - 32)
    await expect(Math.round(rect.height)).toBe(Math.min(540, window.innerWidth))
    await expect(getComputedStyle(box).borderRadius).toBe('16px')
    await expect(getComputedStyle(holder, '::after').content).toBe('none')
    await expect(getComputedStyle(box, '::after').boxShadow).not.toBe('none')
    await expect(gap(title, holder)).toBeGreaterThanOrEqual(0)

    // Every part takes its own clicks back from the card's link.
    const next = canvas.getByRole('button', { name: 'Next page' })
    const caption = canvas.getByText('He pressed the lever with his paw.')
    await expect(hitOnPicture(next)).toBe(next)
    await expect(hitOnPicture(caption).closest('[class*="caption"]')).not.toBeNull()
    const picture = slideLink(canvas, 1)
    await expect(hitOnPicture(picture).closest('a')?.getAttribute('href')).toBe(base.href)

    // The arrow moves the strip, and neither it nor a picture's blank bar opens the post twice.
    await userEvent.click(next)
    await expect(reached).toEqual(['button:Next page'])
    await waitFor(() =>
      expect(canvas.getByRole('group', { name: '2 of 4' }).hasAttribute('inert')).toBe(false),
    )
    await userEvent.click(slideLink(canvas, 2))
    await expect(reached.at(-1)).toBe(`link:${base.href}`)

    // The title link and the action row still work.
    await userEvent.click(title.querySelector('a')!)
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth)

    // Back on the first picture, at rest.
    await userEvent.click(canvas.getByRole('button', { name: 'Previous page' }))
    await waitFor(() =>
      expect(canvas.getByRole('group', { name: '1 of 4' }).hasAttribute('inert')).toBe(false),
    )
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-gallery')
  },
})

/**
 * A gallery behind an NSFW cover. The cover is the blurred first picture, and nothing of the
 * gallery is requested until the button is pressed. Then the arrows work, focus stays on the
 * button (now "Hide NSFW content"), and pressing it covers the gallery again.
 *
 * @summary an NSFW gallery behind a cover, then revealed
 */
export const GalleryNsfw = meta.story({
  name: 'Gallery nsfw',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gallery: cardGallery(NSFW_IMAGE_HREF, 'gallery-nsfw'),
    gate: true,
    kind: 'gallery',
    nsfw: true,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reached = recordClicks(canvasElement)
    const gate = canvasElement.querySelector('details')!
    const summary = gate.querySelector('summary')!
    const view = gate.querySelector<HTMLElement>('[class*="slotView"]')!
    await expect(gate.open).toBe(false)
    await expect(canvas.getByText('View NSFW content')).toBeVisible()
    await expect(summary.querySelector('img')!.getAttribute('src')).toContain('blurred-image-3-4')
    // The closed gallery isn't rendered, so find in page can't match a caption and open the cover.
    await expect(getComputedStyle(view).display).toBe('none')
    // The box is the same height covered and revealed.
    const holder = gate.parentElement!
    const FIXED = Math.min(540, window.innerWidth)
    await expect(Math.abs(holder.getBoundingClientRect().height - FIXED)).toBeLessThanOrEqual(1)
    // The cover keeps the card's corners and its one border.
    await expect(getComputedStyle(summary, '::after').borderRadius).toBe('16px')
    await expect(getComputedStyle(summary, '::after').boxShadow).not.toBe('none')
    await expect(canvas.queryByRole('button', { name: 'Next page' })).toBeNull()
    await expectNotRequested(/probe=gallery-nsfw/)

    await userEvent.click(canvas.getByText('View NSFW content'))
    await expect(gate.open).toBe(true)
    await expect(view.checkVisibility()).toBe(true)
    await expect(Math.abs(holder.getBoundingClientRect().height - FIXED)).toBeLessThanOrEqual(1)
    await expect(
      Math.abs(galleryBox(canvasElement).getBoundingClientRect().height - FIXED),
    ).toBeLessThanOrEqual(1)
    await expect(reached.filter((entry) => entry.startsWith('link:'))).toEqual([])
    const next = canvas.getByRole('button', { name: 'Next page' })
    await expect(next).toBeVisible()
    await expect(hitOnPicture(next)).toBe(next)
    await userEvent.click(next)
    await waitFor(() =>
      expect(canvas.getByRole('group', { name: '2 of 4' }).hasAttribute('inert')).toBe(false),
    )
    await expect(reached.filter((entry) => entry.startsWith('link:'))).toEqual([])

    // Focus can sit on the summary, which reads "Hide" while it has it; pressing it covers the gallery.
    summary.focus({ focusVisible: true } as FocusOptions)
    await expect(summary.innerText).toBe('Hide NSFW content')
    summary.click()
    await expect(gate.open).toBe(false)
    await expect(document.activeElement).toBe(summary)
    await expect(view.checkVisibility()).toBe(false)
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-gallery-nsfw')
  },
})

/**
 * A shared gallery: it runs over the box's side borders with square corners and no border of its
 * own. A click on a picture opens the shared post, as a picture does; only the title in the box
 * opens the original.
 *
 * @summary a shared gallery in a box that shows the original
 */
export const CrosspostGallery = meta.story({
  args: { crosspost: CROSSPOST, gallery: cardGallery(base.href), kind: 'gallery' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { box, boxRect, stats } = await expectCrossBox(canvas, canvasElement)
    const holder = canvasElement.querySelector<HTMLElement>('[class*="galleryBox"]')!
    const inner = galleryBox(canvasElement)
    await expect(holder.getBoundingClientRect().left).toBe(boxRect.left)
    await expect(holder.getBoundingClientRect().right).toBe(boxRect.right)
    await expect(getComputedStyle(holder).borderRadius).toBe('0px')
    await expect(getComputedStyle(inner).borderRadius).toBe('0px')
    await expect(gap(holder, stats)).toBe(0)
    const reached = recordClicks(canvasElement)
    await userEvent.click(slideLink(canvas, 1))
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
    await expect(box.contains(holder)).toBe(true)
    await atRest(canvasElement)
    await expectCardLook(canvasElement, 'post-card-crosspost-gallery')
  },
})

/**
 * A gallery with no pictures takes no space and no clicks, and one with a single picture draws
 * its box with no arrows or dots, at the same fixed height.
 *
 * @summary a card with an empty gallery, and one with a single picture
 */
export const GalleryFew = meta.story({
  name: 'Gallery few',
  args: { kind: 'gallery', gallery: cardGallery(base.href) },
  render: () => (
    <>
      <PostCard
        {...base}
        gallery={{ view: <Gallery items={[]} label="No pictures" /> }}
        kind="gallery"
        postId="empty"
      />
      <PostCard
        {...base}
        gallery={{
          view: (
            <Gallery
              items={[
                {
                  href: base.href,
                  image: sampleImage('16-9'),
                  key: 'only',
                },
              ]}
              label="One picture"
            />
          ),
        }}
        kind="gallery"
        postId="single"
      />
    </>
  ),
  play: async ({ canvas, canvasElement }) => {
    const [empty, single] = [...canvasElement.querySelectorAll('article')]
    const holder = empty!.querySelector<HTMLElement>('[class*="galleryBox"]')!
    await expect(getComputedStyle(holder).display).toBe('none')
    await expect(holder.getBoundingClientRect().height).toBe(0)
    await expect(canvas.queryByRole('group', { name: 'No pictures' })).toBeNull()
    const group = canvas.getByRole('group', { name: 'One picture' })
    await expect(single!.contains(group)).toBe(true)
    await expect(canvas.queryByRole('button', { name: 'Next page' })).toBeNull()
    await expect(Math.round(group.getBoundingClientRect().height)).toBe(
      Math.min(540, window.innerWidth),
    )
  },
})

/**
 * An embed preview as a card passes it: Big Buck Bunny's own still for YouTube, a local file, or
 * the clip's poster for Redgifs, which is portrait (1080 by 1920).
 */
function cardEmbed(provider: 'redgifs' | 'youtube') {
  const redgifs = provider === 'redgifs'
  const still = sampleBigBuckBunny()
  const aspectRatio = redgifs ? 1080 / 1920 : still.width / still.height
  const cover = redgifs ? REDGIFS.poster : still.src
  const player = redgifs ? REDGIFS : YOUTUBE
  return {
    aspectRatio,
    blurred: redgifs ? sampleRedgifsBlurred() : still.blurred,
    view: (
      <EmbedPreview
        aspectRatio={aspectRatio}
        badge={player.badge}
        cover={cover}
        href={player.href}
        label={base.title}
        player={player.player}
      />
    ),
  }
}

/**
 * A GIF clip at a shape, as a card passes it. With `token` the clip and its still take probe
 * names, so a story can prove a cover requests neither.
 */
function cardGif(key: '16-9' | '9-16', token?: string) {
  const video = sampleVideo(key)
  return {
    blurred: video.blurred,
    height: video.height,
    view: (
      <GifMedia
        alt="A bumblebee on flowers"
        clip={token ? bust(video.src, `${token}-clip`) : video.src}
        height={video.height}
        poster={token ? bust(video.poster, `${token}-poster`) : video.poster}
        width={video.width}
      />
    ),
    width: video.width,
  }
}

/** The card's box around the embed or the GIF: the element that holds the cover and the view. */
function mediaHolder(canvasElement: HTMLElement, kind: 'embed' | 'gif') {
  return canvasElement.querySelector<HTMLElement>(`[class*="${kind}Box"]`)!
}

/** The preview's or the GIF's own box, which draws its radius and its border. */
function ownBox(holder: HTMLElement) {
  return holder.querySelector<HTMLElement>('[class*="View"]')!.firstElementChild as HTMLElement
}

/** The height a box of this width and shape has: the shape's height between 220px and 540px. */
function heightFor(width: number, ratio: number) {
  return Math.min(540, Math.max(220, width / ratio))
}

/** Proves the holder is its own box: not in the picture box, one border, and the same size as the box inside. */
async function expectOwnBox(holder: HTMLElement) {
  const inner = ownBox(holder)
  await expect(holder.closest('[class*="media"]')).toBeNull()
  await expect(getComputedStyle(holder, '::after').content).toBe('none')
  await expect(getComputedStyle(inner, '::after').boxShadow).not.toBe('none')
  await expect(
    Math.abs(inner.getBoundingClientRect().height - holder.getBoundingClientRect().height),
  ).toBeLessThanOrEqual(1)
  await expect(
    Math.abs(inner.getBoundingClientRect().width - holder.getBoundingClientRect().width),
  ).toBeLessThanOrEqual(1)
}

/** The ring a focused control draws must lie inside the box that clips it. */
async function expectRingInside(control: HTMLElement, holder: HTMLElement) {
  control.focus({ focusVisible: true } as FocusOptions)
  await expect(control.matches(':focus-visible')).toBe(true)
  const style = getComputedStyle(control)
  await expect(style.outlineStyle).toBe('solid')
  const grow = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
  const ring = control.getBoundingClientRect()
  const clip = holder.getBoundingClientRect()
  await expect(ring.left - grow).toBeGreaterThanOrEqual(clip.left - 0.5)
  await expect(ring.top - grow).toBeGreaterThanOrEqual(clip.top - 0.5)
  await expect(ring.right + grow).toBeLessThanOrEqual(clip.right + 0.5)
  await expect(ring.bottom + grow).toBeLessThanOrEqual(clip.bottom + 0.5)
  control.blur()
}

/**
 * Presses a preview's link and waits for the player's frame, then checks the frame's own
 * attributes, its size and its focus. Nothing inside the frame is read, so a slow or offline
 * provider can't change the result.
 */
async function playEmbed(
  canvasElement: HTMLElement,
  userEvent: { click: (element: Element) => Promise<void> },
  link: Element,
  player: EmbedPlayer = YOUTUBE.player,
) {
  await userEvent.click(link)
  const frame = await waitFor(() => {
    const found = canvasElement.querySelector('iframe')
    if (!found) throw new Error('The player has not loaded')
    return found
  })
  await expect(frame).toHaveAccessibleName(player.title)
  await expect(frame.getAttribute('src')).toBe(player.src)
  await expect(frame.getAttribute('allow')).toBe(player.allow)
  await expect(frame.getAttribute('sandbox')).toBe(player.sandbox)
  await expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin')
  await expect(document.activeElement).toBe(frame)
  const holder = frame.closest<HTMLElement>('[class*="embedBox"]')!
  await expect(boxOf(frame)).toEqual(boxOf(holder))
  return frame
}

/**
 * A YouTube post (Big Buck Bunny). The preview has its own box, radius and border, in the picture's place, the
 * same width and side padding. Its link takes the click, so a tap loads the player in place, never
 * opens the post, and nothing is requested from the provider before it. The story ends back on the
 * preview.
 *
 * @summary a YouTube post whose preview a tap turns into the player
 */
export const Youtube = meta.story({
  args: { embed: cardEmbed('youtube'), kind: 'embed' },
  render: (args) => (
    <Remountable>
      <PostCard {...args} />
    </Remountable>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reached = recordClicks(canvasElement)
    const card = canvas.getByRole('article')
    const title = canvas.getByRole('heading', { level: 2 })
    const holder = mediaHolder(canvasElement, 'embed')
    const rect = holder.getBoundingClientRect()
    const link = canvas.getByRole('link', { name: `Play video: ${base.title}` })

    await expect(Math.round(rect.left)).toBe(Math.round(title.getBoundingClientRect().left))
    await expect(Math.round(rect.width)).toBe(boxOf(card).width - 32)
    await expect(Math.abs(rect.height - heightFor(rect.width, 16 / 9))).toBeLessThanOrEqual(1)
    await expect(getComputedStyle(ownBox(holder)).borderRadius).toBe('16px')
    await expect(gap(title, holder)).toBeGreaterThanOrEqual(0)
    await expectOwnBox(holder)
    await expect(canvasElement.querySelector('iframe')).toBeNull()
    await expect(hitOnPicture(link)).toBe(link)
    await expect(link.querySelector('svg[viewBox="0 0 68 48"]')).not.toBeNull()
    await expectRingInside(link, holder)

    const frame = await playEmbed(canvasElement, userEvent, link)
    await expect(reached.filter((entry) => entry === `link:${base.href}`)).toEqual([])
    await expect(frame.closest('[class*="slotView"]')).not.toBeNull()
    await expect(Math.abs(holder.getBoundingClientRect().height - rect.height)).toBeLessThanOrEqual(
      1,
    )
    await expect(hitOnPicture(frame)).toBe(frame)

    // The story rests on the preview, not on the loaded player.
    remountStory()
    await waitFor(() => expect(canvasElement.querySelector('iframe')).toBeNull())
    await expect(canvas.getByRole('link', { name: `Play video: ${base.title}` })).toBeVisible()
    await atRest(canvasElement)
  },
})

/**
 * A GIF post. The GIF has its own box in the picture's place. A press on the picture opens the post;
 * only the GIF label takes its own press: it stops the clip and plays it again. The story ends
 * with the clip playing.
 *
 * @summary a GIF post whose label stops and starts it, and whose picture opens the post
 */
export const Gif = meta.story({
  args: { gif: cardGif('16-9'), kind: 'gif' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reached = recordClicks(canvasElement)
    const card = canvas.getByRole('article')
    const title = canvas.getByRole('heading', { level: 2 })
    const holder = mediaHolder(canvasElement, 'gif')
    const rect = holder.getBoundingClientRect()
    const video = canvasElement.querySelector('video')!
    const label = canvas.getByRole('button', { name: /GIF$/ })

    await expect(Math.round(rect.left)).toBe(Math.round(title.getBoundingClientRect().left))
    await expect(Math.round(rect.width)).toBe(boxOf(card).width - 32)
    await expect(Math.abs(rect.height - heightFor(rect.width, 16 / 9))).toBeLessThanOrEqual(1)
    await expect(getComputedStyle(ownBox(holder)).borderRadius).toBe('16px')
    await expectOwnBox(holder)
    await expect(hitOnPicture(label)).toBe(label)
    await expectRingInside(label, holder)

    // A press on the picture reaches the card's link; the label takes its own.
    await expect(hitOnPicture(video).closest('a')?.getAttribute('href')).toBe(base.href)
    await userEvent.click(hitOnPicture(video))
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 8000 })
    await userEvent.click(label)
    await expect(reached.at(-1)).toBe('button:Pause GIF')
    await waitFor(() => expect(video.paused).toBe(true))
    await userEvent.click(canvas.getByRole('button', { name: 'Play GIF' }))
    await expect(reached.at(-1)).toBe('button:Play GIF')
    await waitFor(() => expect(video.paused).toBe(false))
    await expect(canvas.getByRole('button', { name: 'Pause GIF' })).toBeVisible()
    await atRest(canvasElement)
  },
})

/**
 * A Redgifs post, usually NSFW, behind the cover. The clip is portrait (1080 by 1920), so the box is
 * 540px high at every width. The cover is the blurred preview, in the same
 * box the player fills, so the card is the same height before and after the reveal. Nothing of the
 * preview is requested until the button is pressed, and the closed preview isn't rendered, so
 * find in page can't open the cover.
 *
 * @summary a portrait Redgifs embed behind an NSFW cover, revealed, then covered again
 */
export const RedgifsNsfw = meta.story({
  name: 'Redgifs NSFW',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    embed: cardEmbed('redgifs'),
    gate: true,
    href: NSFW_IMAGE_HREF,
    kind: 'embed',
    nsfw: true,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reached = recordClicks(canvasElement)
    const gate = canvasElement.querySelector('details')!
    const summary = gate.querySelector('summary')!
    const view = gate.querySelector<HTMLElement>('[class*="slotView"]')!
    const holder = mediaHolder(canvasElement, 'embed')
    const covered = holder.getBoundingClientRect().height
    await expect(Math.round(covered)).toBe(540)
    await expect(gate.open).toBe(false)
    await expect(canvas.getByText('View NSFW content')).toBeVisible()
    await expect(summary.querySelector('img')!.getAttribute('src')).toContain(
      'blurred-embed-redgifs',
    )
    await expect(getComputedStyle(summary.querySelector('img')!).filter).toBe('blur(40px)')
    await expect(getComputedStyle(view).display).toBe('none')
    await expect(canvas.queryByRole('link', { name: /Play video/ })).toBeNull()
    await expect(
      Math.abs(covered - heightFor(holder.getBoundingClientRect().width, 1080 / 1920)),
    ).toBeLessThanOrEqual(1)
    await expect(getComputedStyle(summary, '::after').borderRadius).toBe('16px')
    await expect(getComputedStyle(summary, '::after').boxShadow).not.toBe('none')
    await expectRingInside(summary, holder)
    await expectNotRequested(/SecondhandBrokenGar-poster|redgifs\.com\/ifr/)

    await userEvent.click(canvas.getByText('View NSFW content'))
    await expect(gate.open).toBe(true)
    // The sharp poster loads only now; the player waits for a tap.
    await waitFor(() => expect(requested(/SecondhandBrokenGar-poster/).length).toBeGreaterThan(0))
    await expect(requested(/redgifs\.com\/ifr/)).toEqual([])
    await expect(view.checkVisibility()).toBe(true)
    await expect(Math.abs(holder.getBoundingClientRect().height - covered)).toBeLessThanOrEqual(1)
    await expect(
      Math.abs(ownBox(holder).getBoundingClientRect().height - covered),
    ).toBeLessThanOrEqual(1)
    await expect(reached.filter((entry) => entry.startsWith('link:'))).toEqual([])
    await expectOwnBox(holder)
    await expectRingInside(canvas.getByRole('link', { name: /Play video/ }), holder)
    await expect(canvasElement.querySelector('svg[viewBox="0 0 68 48"]')).toBeNull()

    summary.focus({ focusVisible: true } as FocusOptions)
    await expect(summary.innerText).toBe('Hide NSFW content')
    summary.click()
    await expect(gate.open).toBe(false)
    await expect(view.checkVisibility()).toBe(false)
    await atRest(canvasElement)
  },
})

/**
 * After the reveal, a tap on the preview loads the player in place and doesn't open the post. The
 * story ends with the player loaded.
 *
 * @summary an NSFW embed revealed, then played
 */
export const RedgifsNsfwPlaying = meta.story({
  name: 'Redgifs NSFW playing',
  args: RedgifsNsfw.input.args,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reached = recordClicks(canvasElement)
    const holder = mediaHolder(canvasElement, 'embed')
    await userEvent.click(canvas.getByText('View NSFW content'))
    const link = canvas.getByRole('link', { name: /Play video/ })
    await expect(hitOnPicture(link)).toBe(link)
    const height = holder.getBoundingClientRect().height
    const frame = await playEmbed(canvasElement, userEvent, link, REDGIFS.player)
    await expect(reached.filter((entry) => entry === `link:${NSFW_IMAGE_HREF}`)).toEqual([])
    await expect(Math.abs(holder.getBoundingClientRect().height - height)).toBeLessThanOrEqual(1)
    await expect(hitOnPicture(frame)).toBe(frame)
    await atRest(canvasElement)
  },
})

/**
 * A spoiler GIF behind the cover. Nothing of it is requested, and it doesn't play, until the
 * button is pressed; revealed, it plays in the same box, and pressing the button again covers it
 * and stops it.
 *
 * @summary a spoiler GIF behind a cover, revealed, then covered again
 */
export const GifSpoiler = meta.story({
  name: 'Gif spoiler',
  beforeEach: () => performance.clearResourceTimings(),
  args: {
    gate: true,
    gif: cardGif('16-9', 'gif-spoiler'),
    href: NSFW_IMAGE_HREF,
    kind: 'gif',
    spoiler: true,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const reached = recordClicks(canvasElement)
    const gate = canvasElement.querySelector('details')!
    const summary = gate.querySelector('summary')!
    const view = gate.querySelector<HTMLElement>('[class*="slotView"]')!
    const video = canvasElement.querySelector('video')!
    const holder = mediaHolder(canvasElement, 'gif')
    const covered = holder.getBoundingClientRect().height
    await expect(gate.open).toBe(false)
    await expect(getComputedStyle(view).display).toBe('none')
    await expect(canvas.getByText('View spoiler')).toBeVisible()
    await expect(summary.querySelector('img')!.getAttribute('src')).toContain('blurred-poster-16-9')
    await expect(canvas.queryByRole('button', { name: /GIF$/ })).toBeNull()
    await expect(
      Math.abs(covered - heightFor(holder.getBoundingClientRect().width, 16 / 9)),
    ).toBeLessThanOrEqual(1)
    await expect(getComputedStyle(summary, '::after').boxShadow).not.toBe('none')
    await expect(video.paused).toBe(true)
    await expect(video.hasAttribute('src')).toBe(false)
    await expectRingInside(summary, holder)
    await expectNotRequested(/probe=gif-spoiler/)

    await userEvent.click(canvas.getByText('View spoiler'))
    await expect(gate.open).toBe(true)
    await expect(Math.abs(holder.getBoundingClientRect().height - covered)).toBeLessThanOrEqual(1)
    await expect(reached.filter((entry) => entry.startsWith('link:'))).toEqual([])
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 8000 })
    const label = canvas.getByRole('button', { name: 'Pause GIF' })
    await expect(hitOnPicture(label)).toBe(label)
    await expectOwnBox(holder)
    await expectRingInside(label, holder)

    summary.focus({ focusVisible: true } as FocusOptions)
    await expect(summary.innerText).toBe('Hide spoiler')
    summary.click()
    await expect(gate.open).toBe(false)
    await waitFor(() => expect(video.paused).toBe(true))
    await atRest(canvasElement)
  },
})

/**
 * A GIF whose card is given no size (0 by 0) still shows all of it once revealed: the open box
 * grows to the GIF, so the GIF and its label are never cut off.
 *
 * @summary a gated GIF with no size, revealed
 */
export const GifNoSize = meta.story({
  name: 'Gif no size',
  args: {
    gate: true,
    gif: { ...cardGif('9-16'), height: 0, width: 0 },
    kind: 'gif',
    spoiler: true,
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const holder = mediaHolder(canvasElement, 'gif')
    await userEvent.click(canvas.getByText('View spoiler'))
    const label = canvas.getByRole('button', { name: /GIF$/ })
    const inner = ownBox(holder).getBoundingClientRect()
    const box = holder.getBoundingClientRect()
    await expect(box.height).toBeGreaterThanOrEqual(inner.height - 1)
    await expect(label.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom + 0.5)
    await expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(box.right + 0.5)
    ;(document.activeElement as HTMLElement | null)?.blur()
    await atRest(canvasElement)
  },
})

/**
 * A shared embed: it runs over the box's side borders with square corners and no border of its
 * own. A tap plays it and opens neither post; only the titles open theirs.
 *
 * @summary a shared YouTube post in a box that shows the original
 */
export const CrosspostEmbed = meta.story({
  args: { crosspost: CROSSPOST, embed: cardEmbed('youtube'), kind: 'embed' },
  render: (args) => (
    <Remountable>
      <PostCard {...args} />
    </Remountable>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { box, boxRect, stats, title } = await expectCrossBox(canvas, canvasElement)
    const holder = mediaHolder(canvasElement, 'embed')
    const inner = ownBox(holder)
    const reached = recordClicks(canvasElement)
    await expect(holder.getBoundingClientRect().left).toBe(boxRect.left)
    await expect(holder.getBoundingClientRect().right).toBe(boxRect.right)
    await expect(getComputedStyle(holder).borderRadius).toBe('0px')
    await expect(getComputedStyle(inner).borderRadius).toBe('0px')
    await expect(getComputedStyle(inner, '::after').boxShadow).toContain('rgba(0, 0, 0, 0)')
    await expect(gap(title, holder)).toBe(12)
    await expect(gap(holder, stats)).toBe(0)
    await expect(box.contains(holder)).toBe(true)
    await expect(
      Math.abs(
        holder.getBoundingClientRect().height -
          heightFor(holder.getBoundingClientRect().width, 16 / 9),
      ),
    ).toBeLessThanOrEqual(1)
    await playEmbed(canvasElement, userEvent, canvas.getByRole('link', { name: /Play video/ }))
    await expect(reached.filter((entry) => entry === `link:${base.href}`)).toEqual([])
    await expect(reached.filter((entry) => entry === `link:${CROSSPOST.href}`)).toEqual([])
    remountStory()
    await waitFor(() => expect(canvasElement.querySelector('iframe')).toBeNull())
    await expect(canvas.getByRole('link', { name: /Play video/ })).toBeVisible()
    await atRest(canvasElement)
  },
})

/**
 * A shared GIF: the same square box inside the original's. A press on the picture opens the shared
 * post, as a picture does; only the title in the box opens the original.
 *
 * @summary a shared GIF in a box that shows the original
 */
export const CrosspostGif = meta.story({
  args: { crosspost: CROSSPOST, gif: cardGif('16-9'), kind: 'gif' },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { box, boxRect, stats, title } = await expectCrossBox(canvas, canvasElement)
    const holder = mediaHolder(canvasElement, 'gif')
    const inner = ownBox(holder)
    const reached = recordClicks(canvasElement)
    const video = canvasElement.querySelector('video')!
    await expect(holder.getBoundingClientRect().left).toBe(boxRect.left)
    await expect(holder.getBoundingClientRect().right).toBe(boxRect.right)
    await expect(getComputedStyle(holder).borderRadius).toBe('0px')
    await expect(getComputedStyle(inner).borderRadius).toBe('0px')
    await expect(getComputedStyle(inner, '::after').boxShadow).toContain('rgba(0, 0, 0, 0)')
    await expect(gap(title, holder)).toBe(12)
    await expect(gap(holder, stats)).toBe(0)
    await expect(box.contains(holder)).toBe(true)
    await userEvent.click(hitOnPicture(video))
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 8000 })
    await userEvent.click(canvas.getByRole('button', { name: 'Pause GIF' }))
    await waitFor(() => expect(video.paused).toBe(true))
    await userEvent.click(canvas.getByRole('button', { name: 'Play GIF' }))
    await waitFor(() => expect(video.paused).toBe(false))
    await atRest(canvasElement)
  },
})
