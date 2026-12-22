import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostCard } from '@/components/design/post/post-card'
import { boxOf, byTheme, interact, isCoarsePointer } from '@/components/design/story/play'
import {
  CardPlayer,
  LONG_TITLE,
  MEDIA,
  PREVIEW,
  QUESTION,
  atRest,
  base,
  bust,
  cardEmbed,
  cardGallery,
  cardGif,
  clearRequests,
  closeCovers,
  expectCardLook,
  expectCovered,
  expectNotRequested,
  galleryBox,
  gap,
  heightFor,
  hitAt,
  hitOnPicture,
  isWide,
  mediaHolder,
  mediaProps,
  mergedStory,
  ownBox,
  playCases,
  playEmbed,
  recordClicks,
  slideLink,
  text,
  type Canvas,
  type Case,
} from '@/components/design/story/post-card-kit'
import { remountStory } from '@/components/design/story/remount'
import {
  sampleImage,
  sampleThumbnail,
  sampleThumbnailBlurred,
  sampleVideo,
  ratioOf,
} from '@/components/design/story/sample-media'

const CROSSPOST = {
  comments: '3 comments',
  community: { href: '/r/DogTraining', name: 'DogTraining' },
  dateTime: '2026-12-15T09:00:00.000Z',
  href: '/r/DogTraining/comments/xyz789/our_pug_learned_to_open_the_back_door',
  time: '3 hr. ago',
  title: base.title,
  upvotes: '101 upvotes',
}

type Crosspost = typeof CROSSPOST

/** The original post of a card that shows this kind of media: its own community, and the same title the card has. */
function crossOf(kind: keyof typeof MEDIA, name: string): Crosspost {
  return {
    ...CROSSPOST,
    community: { href: `/r/${name}`, name },
    href: `/r/${name}/comments/xyz789/${MEDIA[kind].title.toLowerCase().replace(/\W+/g, '_')}`,
    title: MEDIA[kind].title,
  }
}

const IMAGE_CROSSPOST = crossOf('image', 'DogPhotos')
const VIDEO_CROSSPOST = crossOf('video', 'Insects')
const GALLERY_CROSSPOST = crossOf('gallery', 'TravelPhotos')
const YOUTUBE_CROSSPOST = crossOf('youtube', 'Movies')
const GIF_CROSSPOST = crossOf('gif', 'NatureGifs')
const LINK_TITLE = 'A field guide to choosing a first dog and what to ask a breeder'
const LINK_CROSSPOST = { ...CROSSPOST, title: LINK_TITLE }
const OWN_TITLE = 'Black puppy on the deck, again'

const BORDER_LIGHT = /^rgba\(0, 0, 0, 0\.0?9\d*\)$/
const BORDER_DARK = /^rgba\(255, 255, 255, 0\.0?9\d*\)$/

/** What a crosspost's box must measure, whatever it holds: its edge, its first line, its title, and its footer. */
async function expectCrossBox(
  canvas: Canvas,
  canvasElement: HTMLElement,
  cross: Crosspost = CROSSPOST,
) {
  const wide = isWide()
  const card = canvas.getByRole('article')
  const header = card.querySelector('header')!
  const box = canvas.getByRole('group', { name: 'Original post' })
  const boxRect = box.getBoundingClientRect()
  const line = box.querySelector('p')!
  const community = canvas.getByRole('link', { name: `r/${cross.community.name}` })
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
  await expect(line.textContent).toBe(`r/${cross.community.name}•3 hr. ago`)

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
  userEvent: { click: (element: Element) => Promise<unknown> },
  box: Element,
  card: Element,
  cardHref: string,
  cross: Crosspost = CROSSPOST,
) {
  const reached = recordClicks(canvasElement)
  const community = box.querySelector('p a')!
  const title = box.querySelector('h2 a, h3 a')!
  await expect(community.getAttribute('href')).toBe(cross.community.href)
  await expect(title.getAttribute('href')).toBe(cross.href)
  await interact(async () => {
    await userEvent.click(community)
    await expect(reached.at(-1)).toBe(`link:${cross.community.href}`)
    await userEvent.click(title)
    await expect(reached.at(-1)).toBe(`link:${cross.href}`)
    // A click on the box's counts, or anywhere else on the card, opens the shared post.
    const stats = box.lastElementChild!
    await userEvent.click(hitOnPicture(stats))
    await expect(reached.at(-1)).toBe(`link:${cardHref}`)
    await userEvent.click(hitAt(card, card.getBoundingClientRect().width - 6, 40))
    await expect(reached.at(-1)).toBe(`link:${cardHref}`)
  })
}

const meta = preview.meta({
  title: 'Organisms/Post card/Crossposts',
  component: PostCard,
  parameters: { layout: 'fullscreen' },
})

const kindCases: Case[] = [
  {
    title: 'Image',
    props: {
      ...mediaProps('image'),
      crosspost: IMAGE_CROSSPOST,
      image: sampleImage('4-3'),
      kind: 'image',
    },
    check: async ({ canvas, canvasElement, postId, postTitle, userEvent }) => {
      const { box, boxRect, card, title } = await expectCrossBox(
        canvas,
        canvasElement,
        IMAGE_CROSSPOST,
      )
      const media = canvasElement
        .querySelector('img[alt]:not([alt=""])')!
        .closest('a')!.parentElement!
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
      await expect(card.getAttribute('aria-labelledby')).toBe(`post-title-${postId}`)
      await expect(canvas.getByRole('article', { name: postTitle })).toBe(card)
      const hit = hitOnPicture(canvasElement.querySelector('img[alt]:not([alt=""])')!)
      await expect(hit.closest('a')?.getAttribute('href')).toBe(base.href)
      // Tab order: "...", the shared post's link (its title hidden), the community, the original's title, the picture, the vote.
      canvas.getByRole('button', { name: 'More' }).focus()
      const hidden = card.querySelector(`a[id="post-title-${postId}"]`)!
      await userEvent.tab()
      await expect(document.activeElement).toBe(hidden)
      await expect(getComputedStyle(hidden).outlineStyle).toBe('none')
      await expect(getComputedStyle(hidden, '::after').outlineStyle).toBe('solid')
      await expect(getComputedStyle(hidden, '::after').outlineWidth).toBe('2px')
      await expect(getComputedStyle(hidden, '::after').outlineColor).toBe(
        byTheme('rgb(1, 102, 141)', 'rgb(2, 185, 251)'),
      )
      await userEvent.tab()
      await expect(document.activeElement).toBe(
        canvas.getByRole('link', { name: `r/${IMAGE_CROSSPOST.community.name}` }),
      )
      await userEvent.tab()
      await expect(document.activeElement).toBe(title.querySelector('a'))
      await userEvent.tab()
      await expect(document.activeElement).toBe(hit.closest('a'))
      await userEvent.tab()
      await expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Upvote/)
      await expectCrossLinks(canvasElement, userEvent, box, card, base.href, IMAGE_CROSSPOST)
      await atRest(canvasElement)
      await expectCardLook(canvasElement, 'post-card-crosspost-image')
    },
  },
  {
    title: 'Own title',
    props: {
      ...mediaProps('image'),
      crosspost: { ...IMAGE_CROSSPOST, title: OWN_TITLE },
      image: sampleImage('4-3'),
      kind: 'image',
    },
    check: async ({ canvas, canvasElement, postTitle, userEvent }) => {
      const wide = isWide()
      const card = canvas.getByRole('article', { name: postTitle })
      const own = canvas.getByRole('heading', { level: 2, name: postTitle })
      const box = canvas.getByRole('group', { name: 'Original post' })
      const original = canvas.getByRole('heading', {
        level: 3,
        name: OWN_TITLE,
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
      await interact(async () => {
        await userEvent.click(own.querySelector('a')!)
        await expect(reached.at(-1)).toBe(`link:${base.href}`)
        await userEvent.click(original.querySelector('a')!)
        await expect(reached.at(-1)).toBe(`link:${IMAGE_CROSSPOST.href}`)
        await userEvent.click(hitOnPicture(canvasElement.querySelector('img[alt]:not([alt=""])')!))
        await expect(reached.at(-1)).toBe(`link:${base.href}`)
      })
      await atRest(canvasElement)
      await expectCardLook(canvasElement, 'post-card-crosspost-own-title')
    },
  },
  {
    title: 'Text',
    props: { crosspost: CROSSPOST, ...text },
    check: async ({ canvas, canvasElement, userEvent }) => {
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
  },
  {
    title: 'Link',
    props: {
      crosspost: LINK_CROSSPOST,
      title: LINK_TITLE,
      kind: 'link',
      thumbnail: sampleThumbnail(1),
      thumbnailBlurred: sampleThumbnailBlurred(1),
      url: 'https://example.com/guides/first-dog/choosing-a-breeder',
    },
    check: async ({ canvas, canvasElement, userEvent }) => {
      const wide = isWide()
      const { box, boxRect, card, stats, title } = await expectCrossBox(
        canvas,
        canvasElement,
        LINK_CROSSPOST,
      )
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
  },
  {
    title: 'Video',
    props: {
      ...mediaProps('video'),
      crosspost: VIDEO_CROSSPOST,
      kind: 'video',
      video: {
        ...sampleVideo('16-9'),
        player: <CardPlayer label={MEDIA.video.title} ratio="16-9" />,
      },
    },
    check: async ({ canvas, canvasElement, userEvent }) => {
      const { box, boxRect, card, stats, title } = await expectCrossBox(
        canvas,
        canvasElement,
        VIDEO_CROSSPOST,
      )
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
      await expectCrossLinks(canvasElement, userEvent, box, card, base.href, VIDEO_CROSSPOST)
      await atRest(canvasElement)
    },
  },
  {
    title: 'Gallery',
    props: {
      ...mediaProps('gallery'),
      crosspost: GALLERY_CROSSPOST,
      gallery: cardGallery(base.href),
      kind: 'gallery',
    },
    check: async ({ canvas, canvasElement, userEvent }) => {
      const { box, boxRect, stats } = await expectCrossBox(canvas, canvasElement, GALLERY_CROSSPOST)
      const holder = canvasElement.querySelector<HTMLElement>('[class*="galleryBox"]')!
      const inner = galleryBox(canvasElement)
      await expect(holder.getBoundingClientRect().left).toBe(boxRect.left)
      await expect(holder.getBoundingClientRect().right).toBe(boxRect.right)
      await expect(getComputedStyle(holder).borderRadius).toBe('0px')
      await expect(getComputedStyle(inner).borderRadius).toBe('0px')
      await expect(gap(holder, stats)).toBe(0)
      const reached = recordClicks(canvasElement)
      await interact(async () => {
        await userEvent.click(slideLink(canvas, 1))
        await expect(reached.at(-1)).toBe(`link:${base.href}`)
      })
      await expect(box.contains(holder)).toBe(true)
      await atRest(canvasElement)
      await expectCardLook(canvasElement, 'post-card-crosspost-gallery')
    },
  },
  {
    title: 'YouTube',
    remount: true,
    props: {
      ...mediaProps('youtube'),
      crosspost: YOUTUBE_CROSSPOST,
      embed: cardEmbed('youtube'),
      kind: 'embed',
    },
    check: async ({ canvas, canvasElement, userEvent }) => {
      const { box, boxRect, stats, title } = await expectCrossBox(
        canvas,
        canvasElement,
        YOUTUBE_CROSSPOST,
      )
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
      await interact(async () => {
        await playEmbed(canvasElement, userEvent, canvas.getByRole('link', { name: /Play video/ }))
        await expect(reached.filter((entry) => entry === `link:${base.href}`)).toEqual([])
        await expect(reached.filter((entry) => entry === `link:${YOUTUBE_CROSSPOST.href}`)).toEqual(
          [],
        )
        remountStory()
        await waitFor(() => expect(canvasElement.querySelector('iframe')).toBeNull())
        await expect(canvas.getByRole('link', { name: /Play video/ })).toBeVisible()
      })
      await atRest(canvasElement)
    },
  },
  {
    title: 'GIF',
    props: {
      ...mediaProps('gif'),
      crosspost: GIF_CROSSPOST,
      gif: cardGif('16-9'),
      kind: 'gif',
    },
    check: async ({ canvas, canvasElement, userEvent }) => {
      const { box, boxRect, stats, title } = await expectCrossBox(
        canvas,
        canvasElement,
        GIF_CROSSPOST,
      )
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
      await waitFor(() => expect(video.paused).toBe(false), { timeout: 8000 })
      await interact(async () => {
        await userEvent.click(hitOnPicture(video))
        await expect(reached.at(-1)).toBe(`link:${base.href}`)
        await userEvent.click(canvas.getByRole('button', { name: 'Pause GIF' }))
        await waitFor(() => expect(video.paused).toBe(true))
        await userEvent.click(canvas.getByRole('button', { name: 'Play GIF' }))
        await waitFor(() => expect(video.paused).toBe(false))
      })
      await atRest(canvasElement)
    },
  },
  {
    title: 'Flair',
    props: { crosspost: CROSSPOST, flair: QUESTION, ...text },
    check: async ({ canvas, canvasElement }) => {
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
  },
]

const coveredCases: Case[] = [
  {
    title: 'NSFW image',
    props: {
      ...mediaProps('image'),
      crosspost: IMAGE_CROSSPOST,
      gate: true,
      image: { ...sampleImage('4-3'), src: bust(sampleImage('4-3').src, 'cross-nsfw') },
      kind: 'image',
      nsfw: true,
    },
    check: async ({ canvas, canvasElement, userEvent }) => {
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
      await atRest(canvasElement)
      await expectCardLook(canvasElement, 'post-card-crosspost-nsfw')
      await interact(async () => {
        const reached = recordClicks(canvasElement)
        await userEvent.click(canvas.getByText('View NSFW content'))
        await expect(gateElement.open).toBe(true)
        await expect(reached).toEqual([])
        await expect(canvas.getByRole('img', { name: ratioOf('4-3').alt })).toBeVisible()
        await expect(getComputedStyle(media).borderRadius).toBe('0px')
        gateElement.open = false
        await expect(canvas.getByText('View NSFW content')).toBeVisible()

        closeCovers(canvasElement)
      })
    },
  },
  {
    title: 'Spoiler text',
    props: { crosspost: CROSSPOST, gate: true, spoiler: true, ...text },
    check: async ({ canvas, canvasElement, userEvent }) => {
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
      await atRest(canvasElement)
      await expectCardLook(canvasElement, 'post-card-crosspost-spoiler-text')
      await interact(async () => {
        const reached = recordClicks(canvasElement)
        await userEvent.click(summary)
        await expect(gate.open).toBe(true)
        await expect(reached).toEqual([])
        await expect(canvasElement.innerText).toContain(PREVIEW.slice(0, 30))
        gate.open = false
        await expect(canvas.getByText('View spoiler')).toBeVisible()

        closeCovers(canvasElement)
      })
    },
  },
]

const longNameCases: Case[] = [
  {
    title: 'Long names at 320px',
    width: 'narrowest',
    props: {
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
    check: async ({ canvas, canvasElement }) => {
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
  },
]

/**
 * A picture post that shares another post with the same title. The title is drawn once, in the
 * box, as the card's only heading. The picture covers the box's side borders and has square
 * corners, and the card's link still opens the shared post. The same box holds a shared text
 * post (the preview sits 12 in from the box's edge), link post (the address and thumbnail sit 12
 * in), video (the player fills the picture box), gallery, YouTube preview and GIF (each runs over
 * the box's side borders with square corners and no border of its own; a tap plays the embed and
 * opens neither post, and only the titles open theirs). A shared post with a title of its own
 * keeps it above the box as the heading, with the original's title a lower heading in the box. A
 * shared post with a flair and no title of its own puts the pill right under the header.
 *
 * @summary a shared post of each kind in a box that shows the original
 */
export const Kinds = meta.story({
  name: 'Kinds',
  ...mergedStory(kindCases),
})

/**
 * A shared NSFW picture behind its cover: the cover fills the box's media area with square
 * corners, and the button reveals the picture without opening either post. A shared spoiler text
 * post sits behind an 88px cover, 12 in from each side, with square corners; the button reveals
 * the text without opening either post.
 *
 * @summary a shared NSFW picture and a shared spoiler text post behind covers
 */
export const Covered = meta.story({
  name: 'Covered',
  beforeEach: clearRequests,
  ...mergedStory(coveredCases),
})

/**
 * A long community name and a long title on a 320px screen: the name is cut with an ellipsis, the
 * time stays whole, the title wraps inside the box, and nothing scrolls sideways.
 *
 * @summary a shared post with long names on a 320px screen
 */
export const LongNames = meta.story({
  name: 'Long names',
  ...mergedStory(longNameCases),
})

/** The steps that play or reveal run here, out of the sidebar, so the stories above never leave their named state. */
export const KindsPlay = Kinds.extend({
  name: 'Kinds play and reveal',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCases(kindCases, { interactive: true }),
})

export const CoveredReveal = Covered.extend({
  name: 'Covered reveal',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCases(coveredCases, { interactive: true }),
})
