import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Gallery } from '@/components/design/media/gallery'
import { EmbedPreview } from '@/components/design/post/embed-preview'
import { PostCard } from '@/components/design/post/post-card'
import { VotePost } from '@/components/design/post/vote'
import { AUDIO, REDGIFS } from '@/components/design/story/embed-players'
import { boxOf, byTheme, interact } from '@/components/design/story/play'
import {
  CardPlayer,
  PREVIEW,
  GALLERY_CAPTION,
  MEDIA,
  atRest,
  base,
  cardEmbed,
  cardGallery,
  cardGif,
  expectCardLook,
  expectOwnBox,
  expectRingInside,
  expectShape,
  galleryBox,
  gap,
  heightFor,
  hitOnPicture,
  inColumn,
  isWide,
  mediaHolder,
  ownBox,
  mediaProps,
  mergedStory,
  playCheck,
  playEmbed,
  recordClicks,
  remountable,
  slideLink,
  type Case,
  type Check,
} from '@/components/design/story/post-card-kit'
import { remountStory } from '@/components/design/story/remount'
import {
  sampleAvatar,
  sampleImage,
  sampleThumbnail,
  sampleThumbnailBlurred,
  ratioOf,
} from '@/components/design/story/sample-media'
import { Action } from '@/components/design/ui/action'

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Organisms/Post card',
  component: PostCard,
  parameters: { layout: 'fullscreen' },
})

const checkText: Check = async ({ canvas, canvasElement }) => {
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
}

const checkImage: Check = async ({ canvas, canvasElement, userEvent }) => {
  const wide = isWide()
  const reached = recordClicks(canvasElement)
  const picture = canvas.getByRole('img', { name: ratioOf('4-3').alt })
  const link = picture.closest('a')!
  const box = link.parentElement!
  const title = canvas.getByRole('heading', { level: 2 })
  const footer = canvasElement.querySelector('footer')!
  await expect(canvasElement.querySelectorAll('img')).toHaveLength(3)
  // The picture's link covers the box and hands the picture to the full-screen viewer.
  await expect(boxOf(link)).toEqual(boxOf(box))
  await expect(link.hasAttribute('data-picture')).toBe(true)
  await expect(link.dataset.src).toBe(picture.getAttribute('src'))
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
  await expectCardLook(canvasElement, 'post-card-image')
  await interact(async () => {
    await userEvent.click(hit)
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
  })
}

const checkGallery: Check = async ({ canvas, canvasElement, userEvent }) => {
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
  const caption = canvas.getByText(GALLERY_CAPTION)
  await expect(hitOnPicture(next)).toBe(next)
  await expect(hitOnPicture(caption).closest('[class*="caption"]')).not.toBeNull()
  const picture = slideLink(canvas, 1)
  await expect(hitOnPicture(picture).closest('a')?.getAttribute('href')).toBe(base.href)

  await atRest(canvasElement)
  await expectCardLook(canvasElement, 'post-card-gallery')
  await interact(async () => {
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
  })
}

const emptyGalleryCase: Case = {
  title: 'Empty gallery',
  props: {
    ...mediaProps('gallery'),
    gallery: { view: <Gallery items={[]} label="No pictures" /> },
    kind: 'gallery',
  },
  check: async ({ canvas, canvasElement }) => {
    const holder = canvasElement.querySelector<HTMLElement>('[class*="galleryBox"]')!
    await expect(getComputedStyle(holder).display).toBe('none')
    await expect(holder.getBoundingClientRect().height).toBe(0)
    await expect(canvas.queryByRole('group', { name: 'No pictures' })).toBeNull()
  },
}

const onePictureCase: Case = {
  title: 'One picture',
  props: {
    ...mediaProps('gallery'),
    gallery: {
      view: (
        <Gallery
          items={[{ href: base.href, image: sampleImage('16-9'), key: 'only' }]}
          label="One picture"
        />
      ),
    },
    kind: 'gallery',
  },
  check: async ({ canvas, canvasElement }) => {
    const single = canvasElement.querySelector('article')!
    const group = canvas.getByRole('group', { name: 'One picture' })
    await expect(single.contains(group)).toBe(true)
    await expect(canvas.queryByRole('button', { name: 'Next page' })).toBeNull()
    await expect(Math.round(group.getBoundingClientRect().height)).toBe(
      Math.min(540, window.innerWidth),
    )
  },
}

const checkVideo: Check = async ({ canvas, canvasElement, userEvent }) => {
  const reached = recordClicks(canvasElement)
  await expectShape(canvasElement, 'video', '16-9')
  const video = canvasElement.querySelector('video')!
  await interact(async () => {
    await userEvent.click(video)
    await expect(reached.filter((entry) => entry.startsWith('link:'))).toEqual([])
    // The story rests on the poster, before the first play.
    video.pause()
    remountStory()
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Play' })).toBeVisible())
  })
  await atRest(canvasElement)
}

const checkLink: Check = async ({ canvas, canvasElement }) => {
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
}

const noThumbnailCase: Case = {
  title: 'No thumbnail',
  props: {
    kind: 'link',
    title: 'A field guide to choosing a first dog and what to ask a breeder',
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  check: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('a[tabindex="-1"]')).toBeNull()
    const title = canvas.getByRole('heading', { level: 2 })
    const card = canvas.getByRole('article')
    await expect(Math.round(title.getBoundingClientRect().width)).toBe(boxOf(card).width - 32)
  },
}

const longAddressCase: Case = {
  title: 'Long address',
  props: {
    kind: 'link',
    thumbnail: sampleThumbnail(1),
    title: 'Dog care notes',
    url: 'https://example.com/guides/first-dog/breeders/questions/health-testing/puppy-socialization-schedules-and-timelines',
  },
  check: async ({ canvas, canvasElement }) => {
    const address = canvas.getByRole('link', { name: /^https:\/\/example\.com/ })
    await expect(boxOf(address).height).toBe(isWide() ? 20 : 16)
    await expect(getComputedStyle(address).textOverflow).toBe('ellipsis')
    const card = canvasElement.querySelector('article')!
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
  },
}

const checkYouTube: Check = async ({ canvas, canvasElement, postTitle, userEvent }) => {
  const reached = recordClicks(canvasElement)
  const card = canvas.getByRole('article')
  const title = canvas.getByRole('heading', { level: 2 })
  const holder = mediaHolder(canvasElement, 'embed')
  const rect = holder.getBoundingClientRect()
  const link = canvas.getByRole('link', { name: `Play video: ${postTitle}` })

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

  await interact(async () => {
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
    await expect(canvas.getByRole('link', { name: `Play video: ${postTitle}` })).toBeVisible()
  })
  await atRest(canvasElement)
}

const checkGif: Check = async ({ canvas, canvasElement, userEvent }) => {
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
  await waitFor(() => expect(video.paused).toBe(false), { timeout: 8000 })
  await interact(async () => {
    await userEvent.click(hitOnPicture(video))
    await expect(reached.at(-1)).toBe(`link:${base.href}`)
    await userEvent.click(label)
    await expect(reached.at(-1)).toBe('button:Pause GIF')
    await waitFor(() => expect(video.paused).toBe(true))
    await userEvent.click(canvas.getByRole('button', { name: 'Play GIF' }))
    await expect(reached.at(-1)).toBe('button:Play GIF')
    await waitFor(() => expect(video.paused).toBe(false))
    await expect(canvas.getByRole('button', { name: 'Pause GIF' })).toBeVisible()
  })
  await atRest(canvasElement)
}

const checkRedgifs: Check = async ({ canvas, canvasElement, postTitle, userEvent }) => {
  const reached = recordClicks(canvasElement)
  const holder = mediaHolder(canvasElement, 'embed')
  const rect = holder.getBoundingClientRect()
  const link = canvas.getByRole('link', { name: `Play video: ${postTitle}` })
  // The clip is portrait (1080 by 1920), so the box is 540px high at every width.
  await expect(Math.round(rect.height)).toBe(540)
  await expect(Math.abs(rect.height - heightFor(rect.width, 1080 / 1920))).toBeLessThanOrEqual(1)
  await expectOwnBox(holder)
  await expect(canvasElement.querySelector('iframe')).toBeNull()
  await expect(hitOnPicture(link)).toBe(link)
  await expectRingInside(link, holder)
  await interact(async () => {
    const frame = await playEmbed(canvasElement, userEvent, link, REDGIFS.player)
    await expect(reached.filter((entry) => entry === `link:${base.href}`)).toEqual([])
    await expect(Math.abs(holder.getBoundingClientRect().height - rect.height)).toBeLessThanOrEqual(
      1,
    )
    await expect(hitOnPicture(frame)).toBe(frame)
    remountStory()
    await waitFor(() => expect(canvasElement.querySelector('iframe')).toBeNull())
    await expect(canvas.getByRole('link', { name: `Play video: ${postTitle}` })).toBeVisible()
  })
  await atRest(canvasElement)
}

/**
 * A text post. The preview shows 3 lines on a phone and 6 from 768px wide.
 *
 * @summary a feed post with a few lines of text
 */
export const Text = meta.story({
  name: 'Text',
  args: {
    more: <Action aria-label="More" icon="more" place="comment" />,
    save: <Action aria-label="Save" icon="saved" label="Save" place="post" />,
    share: <Action icon="share" label="Share" place="post" />,
    vote: <VotePost count="1.2K" score={1204} vote="none" />,
    commentCount: '84',
    commentLabel: '84 comments',
    community: { href: '/r/PugLife', name: 'PugLife', src: sampleAvatar(1) },
    dateTime: '2026-12-15T12:00:00.000Z',
    href: '/r/PugLife/comments/abc123/our_pug_learned_to_open_the_back_door',
    postId: 'abc123',
    time: '3 hr. ago',
    title: 'Our pug learned to open the back door',
    kind: 'text',
    preview: PREVIEW,
  },
  decorators: [inColumn],
  play: playCheck(checkText),
})

/**
 * An image post. The picture sits in a box with 16px corners and a 10% edge at every width, over a
 * full-strength copy of itself blurred 12px. The box is as high as the picture's shape asks,
 * between 220px and 540px.
 *
 * @summary a post with a picture on a blurred backdrop
 */
export const Image = meta.story({
  name: 'Image',
  args: { ...base, ...mediaProps('image'), kind: 'image', image: sampleImage('4-3') },
  decorators: [inColumn],
  play: playCheck(checkImage),
})

/**
 * A gallery post. The box is the same width, radius and side padding as a picture's, and a fixed
 * height, whatever the pictures' shapes. Its arrows, dots and caption take clicks; a picture
 * opens the post, and a vertical scroll over it still scrolls the page.
 *
 * @summary a feed post with a picture gallery
 */
export const GalleryPost = meta.story({
  name: 'Gallery',
  args: { ...base, ...mediaProps('gallery'), gallery: cardGallery(base.href), kind: 'gallery' },
  decorators: [inColumn],
  play: playCheck(checkGallery),
})

/**
 * A gallery with no pictures takes no space and no clicks. A gallery with a single picture draws
 * its box with no arrows or dots, at the same fixed height.
 *
 * @summary a card with an empty gallery, and one with a single picture
 */
export const GalleryShapes = meta.story({
  name: 'Gallery shapes',
  tags: HIDDEN,
  ...mergedStory([emptyGalleryCase, onePictureCase]),
})

/**
 * A video post. The player is the real one, in the card's `video.player` slot. It sits above the
 * card link, so pressing it plays the video and never opens the post. The story ends on the
 * poster, before the first play.
 *
 * @summary a video post with its player above the card link
 */
export const Video = meta.story({
  name: 'Video',
  args: {
    ...base,
    ...mediaProps('video'),
    href: '/r/Bumblebees/comments/vid123/bumblebee_flowers',
    kind: 'video',
    video: {
      height: 9,
      player: <CardPlayer label={MEDIA.video.title} ratio="16-9" />,
      width: 16,
    },
  },
  decorators: [remountable, inColumn],
  play: playCheck(checkVideo),
})

/**
 * A link post with a thumbnail: a slim card with the title and address on the left and a small
 * picture on the right. The address is written out in full, in the link color.
 *
 * @summary a post that links out, with a thumbnail
 */
export const Link = meta.story({
  name: 'Link',
  args: {
    ...base,
    kind: 'link',
    thumbnail: sampleThumbnail(1),
    thumbnailBlurred: sampleThumbnailBlurred(1),
    title: 'A field guide to choosing a first dog and what to ask a breeder',
    url: 'https://example.com/guides/first-dog/choosing-a-breeder',
  },
  decorators: [inColumn],
  play: playCheck(checkLink),
})

/**
 * A link post with no thumbnail: the title and address use the full width. A long address stays on
 * one line and ends in an ellipsis.
 *
 * @summary a link post without a thumbnail, and one with a very long address
 */
export const LinkShapes = meta.story({
  name: 'Link shapes',
  ...mergedStory([noThumbnailCase, longAddressCase]),
})

/**
 * A YouTube post (Big Buck Bunny). The preview has its own box, radius and border, in the picture's
 * place, the same width and side padding. Its link takes the click, so a tap loads the player in
 * place, never opens the post, and nothing is requested from the provider before it. The story ends
 * back on the preview.
 *
 * @summary a YouTube post whose preview a tap turns into the player
 */
export const YouTube = meta.story({
  name: 'YouTube',
  args: { ...base, ...mediaProps('youtube'), embed: cardEmbed('youtube'), kind: 'embed' },
  decorators: [remountable, inColumn],
  play: playCheck(checkYouTube),
})

/**
 * A GIF post. The GIF has its own box in the picture's place. A press on the picture opens the post;
 * only the GIF label takes its own press: it stops the clip and plays it again. The story ends
 * with the clip playing.
 *
 * @summary a GIF post whose label stops and starts it, and whose picture opens the post
 */
export const Gif = meta.story({
  name: 'GIF',
  args: { ...base, ...mediaProps('gif'), gif: cardGif('16-9'), kind: 'gif' },
  decorators: [inColumn],
  play: playCheck(checkGif),
})

/**
 * A Redgifs post: a portrait clip (1080 by 1920), so the box is 540px high at every width. A tap
 * loads the player in place and never opens the post. The story ends back on the preview.
 *
 * @summary a portrait Redgifs post whose preview a tap turns into the player
 */
export const Redgifs = meta.story({
  name: 'Redgifs',
  tags: HIDDEN,
  args: { ...base, ...mediaProps('redgifs'), embed: cardEmbed('redgifs'), kind: 'embed' },
  decorators: [remountable, inColumn],
  play: playCheck(checkRedgifs),
})

const audioArgs = {
  ...base,
  embed: {
    aspectRatio: 16 / 9,
    height: AUDIO.spotifyTrack.height,
    blurred: sampleThumbnailBlurred(1),
    view: <EmbedPreview cover={sampleThumbnail(1)} {...AUDIO.spotifyTrack} />,
  },
  kind: 'embed' as const,
  title: AUDIO.spotifyTrack.label,
}

/**
 * A Spotify or SoundCloud post: the preview is the player's own fixed height, not a shape, and a
 * press loads the player there. Nothing is requested from the provider before it.
 *
 * @summary an audio post whose preview a tap turns into the player
 */
export const Audio = meta.story({
  name: 'Audio',
  args: audioArgs,
  decorators: [inColumn],
  play: async ({ canvas, canvasElement }) => {
    const link = canvas.getByRole('link', { name: `Play audio: ${AUDIO.spotifyTrack.label}` })
    await expect(boxOf(link.parentElement!).height).toBe(152)
    await expect(boxOf(link.parentElement!.closest('[style*="height"]')!).height).toBe(152)
    await expect(hitOnPicture(link)).toBe(link)
    await expect(canvasElement.querySelector('iframe')).toBeNull()
  },
})

/**
 * The same post behind an NSFW cover, which is the player's height too.
 *
 * @summary an audio post behind an NSFW cover
 */
export const AudioCovered = meta.story({
  name: 'Audio covered',
  tags: HIDDEN,
  args: { ...audioArgs, gate: true, nsfw: true },
  decorators: [inColumn],
  play: async ({ canvas, canvasElement }) => {
    const summary = canvasElement.querySelector('summary')!
    await expect(boxOf(summary).height).toBe(152)
    await expect(canvas.queryByRole('link', { name: /Play audio/ })).toBeNull()
    await expect(canvasElement.querySelector('iframe')).toBeNull()
  },
})

/** The steps that change the screen run here, out of the sidebar, so the stories above never leave their named state. */
export const ImageOpens = Image.extend({
  name: 'Image opens the post',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCheck(checkImage, { interactive: true }),
})

export const GalleryTurns = GalleryPost.extend({
  name: 'Gallery turns its pages',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCheck(checkGallery, { interactive: true }),
})

export const VideoPlays = Video.extend({
  name: 'Video plays',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCheck(checkVideo, { interactive: true }),
})

export const YouTubePlays = YouTube.extend({
  name: 'YouTube plays in place',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCheck(checkYouTube, { interactive: true }),
})

export const GifStops = Gif.extend({
  name: 'GIF stops and plays',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCheck(checkGif, { interactive: true }),
})

export const RedgifsPlays = Redgifs.extend({
  name: 'Redgifs plays in place',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCheck(checkRedgifs, { interactive: true }),
})
