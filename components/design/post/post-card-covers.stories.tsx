import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostCard } from '@/components/design/post/post-card'
import { boxOf, interact } from '@/components/design/story/play'
import {
  CardPlayer,
  MEDIA,
  NSFW_IMAGE_HREF,
  PREVIEW,
  SPOILER_HREF,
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
  expectOwnBox,
  expectRevealAndKeyboard,
  expectRingInside,
  galleryBox,
  heightFor,
  hitAt,
  hitOnPicture,
  inColumn,
  isWide,
  mediaHolder,
  mediaProps,
  mergedStory,
  ownBox,
  playCases,
  playCheck,
  recordClicks,
  requested,
  text,
  type Case,
  type Check,
} from '@/components/design/story/post-card-kit'
import {
  sampleAvatar,
  sampleImage,
  sampleThumbnail,
  sampleThumbnailBlurred,
  sampleVideo,
  ratioOf,
} from '@/components/design/story/sample-media'

const meta = preview.meta({
  title: 'Organisms/Post card covers',
  component: PostCard,
  parameters: { layout: 'fullscreen' },
})

const checkNsfwImage: Check = async ({ canvas, canvasElement }) => {
  const wide = isWide()
  const gate = canvasElement.querySelector('details')!
  const cover = canvasElement.querySelector('details img')!
  const button = canvas.getByText('View NSFW content').parentElement!
  await expect(gate.open).toBe(false)
  // Same box as the normal 4:3 image: content width, 16px corners, the box's own edge line.
  const box = gate.parentElement!
  const width = wide ? 588 : window.innerWidth - 32
  await expect(boxOf(box).width).toBe(width)
  await expect(Math.abs(box.getBoundingClientRect().height - (width * 3) / 4)).toBeLessThanOrEqual(
    1,
  )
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
  await expect(requested(/image-4-3\.jpg/).filter((name) => !name.includes('blurred'))).toEqual([])
  // The button is above the card link.
  button.scrollIntoView({ block: 'center' })
  const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
  await expect(button.closest('summary')!.contains(hit)).toBe(true)
  // The story rests closed, with the button showing.
  await expect(gate.open).toBe(false)
  await expectCardLook(canvasElement, 'post-card-nsfw-image')
}

const checkNsfwGallery: Check = async ({ canvas, canvasElement, userEvent }) => {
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

  await atRest(canvasElement)
  await expectCardLook(canvasElement, 'post-card-gallery-nsfw')
  await interact(async () => {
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
  })
}

const checkNsfwRedgifs: Check = async ({ canvas, canvasElement, userEvent }) => {
  const reached = recordClicks(canvasElement)
  const gate = canvasElement.querySelector('details')!
  const summary = gate.querySelector('summary')!
  const view = gate.querySelector<HTMLElement>('[class*="slotView"]')!
  const holder = mediaHolder(canvasElement, 'embed')
  const covered = holder.getBoundingClientRect().height
  await expect(Math.round(covered)).toBe(540)
  await expect(gate.open).toBe(false)
  await expect(canvas.getByText('View NSFW content')).toBeVisible()
  await expect(summary.querySelector('img')!.getAttribute('src')).toContain('blurred-embed-redgifs')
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

  await interact(async () => {
    await userEvent.click(canvas.getByText('View NSFW content'))
    await expect(gate.open).toBe(true)
    // The sharp poster loads only now; the player waits for a tap.
    await waitFor(() => expect(requested(/SecondhandBrokenGar-poster/).length).toBeGreaterThan(0), {
      timeout: 8000,
    })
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
  })
  await atRest(canvasElement)
}

const spoilerImageCases: Case[] = [
  {
    title: 'Spoiler image',
    props: {
      ...mediaProps('image'),
      gate: true,
      image: { ...sampleImage('4-3'), src: bust(sampleImage('4-3').src, 'spoiler-image') },
      kind: 'image',
      spoiler: true,
      href: SPOILER_HREF,
      postId: 'spoil1',
    },
    check: async ({ canvas, canvasElement, userEvent }) => {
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
      await interact(async () => {
        const reached = await expectRevealAndKeyboard(
          canvasElement,
          userEvent,
          'View spoiler',
          'Hide spoiler',
        )
        await waitFor(() =>
          expect(
            photo.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }),
          ).toBe(true),
        )
        const hit = hitOnPicture(photo)
        await userEvent.click(hit)
        await expect(reached.at(-1)).toBe(`link:${SPOILER_HREF}`)
        closeCovers(canvasElement)
      })
    },
  },
  {
    title: 'No blurred copy',
    props: {
      ...mediaProps('image'),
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
    check: async ({ canvasElement, userEvent }) => {
      const { summary } = await expectCovered(canvasElement, 'View spoiler')
      await expect(summary.querySelector('img')).toBeNull()
      const frame = summary.querySelector('span[class*="coverFrame"]')!
      await expect(getComputedStyle(frame).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
      await expectNotRequested(/probe=spoiler-plain/)
      await interact(async () => {
        await expectRevealAndKeyboard(canvasElement, userEvent, 'View spoiler', 'Hide spoiler')
        closeCovers(canvasElement)
      })
    },
  },
]

const spoilerMediaCases: Case[] = [
  {
    title: 'Spoiler video',
    props: {
      gate: true,
      kind: 'video',
      spoiler: true,
      ...mediaProps('video'),
      href: '/r/Bumblebees/comments/spoil2/bumblebee_flowers',
      postId: 'spoil2',
      video: {
        height: 9,
        player: <CardPlayer label={MEDIA.video.title} lazy ratio="16-9" />,
        blurred: sampleVideo('16-9').blurred,
        width: 16,
      },
    },
    check: async ({ canvasElement, userEvent }) => {
      const { gate } = await expectCovered(canvasElement, 'View spoiler')
      const video = canvasElement.querySelector('video')!
      await expect(video).not.toBeVisible()
      await expect(video.paused).toBe(true)
      await expect(video.readyState).toBe(0)
      await expectNotRequested(/video-16-9\.webm|(^|\/)poster-16-9\.jpg/)
      await expect(gate.querySelector('summary img')!.getAttribute('src')).toContain(
        'blurred-poster-16-9',
      )
      await interact(async () => {
        await expectRevealAndKeyboard(canvasElement, userEvent, 'View spoiler', 'Hide spoiler')
        await expect(video).toBeVisible()
        await expect(video.paused).toBe(true)
        closeCovers(canvasElement)
      })
    },
  },
  {
    title: 'Spoiler GIF',
    props: {
      ...mediaProps('gif'),
      gate: true,
      gif: cardGif('16-9', 'gif-spoiler', true),
      href: NSFW_IMAGE_HREF,
      kind: 'gif',
      spoiler: true,
    },
    check: async ({ canvas, canvasElement, userEvent }) => {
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
      await expect(summary.querySelector('img')!.getAttribute('src')).toContain(
        'blurred-poster-16-9',
      )
      await expect(canvas.queryByRole('button', { name: /GIF$/ })).toBeNull()
      await expect(
        Math.abs(covered - heightFor(holder.getBoundingClientRect().width, 16 / 9)),
      ).toBeLessThanOrEqual(1)
      await expect(getComputedStyle(summary, '::after').boxShadow).not.toBe('none')
      await expect(video.paused).toBe(true)
      await expect(video.hasAttribute('src')).toBe(false)
      await expectRingInside(summary, holder)
      await expectNotRequested(/probe=gif-spoiler/)

      await interact(async () => {
        await userEvent.click(canvas.getByText('View spoiler'))
        await expect(gate.open).toBe(true)
        await expect(Math.abs(holder.getBoundingClientRect().height - covered)).toBeLessThanOrEqual(
          1,
        )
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
      })
    },
  },
  {
    title: 'GIF with no size',
    props: {
      ...mediaProps('waterfall'),
      gate: true,
      gif: { ...cardGif('9-16', undefined, true), height: 0, width: 0 },
      kind: 'gif',
      spoiler: true,
    },
    check: async ({ canvas, canvasElement, userEvent }) => {
      const holder = mediaHolder(canvasElement, 'gif')
      await interact(async () => {
        await userEvent.click(canvas.getByText('View spoiler'))
        const label = canvas.getByRole('button', { name: /GIF$/ })
        const inner = ownBox(holder).getBoundingClientRect()
        const box = holder.getBoundingClientRect()
        await expect(box.height).toBeGreaterThanOrEqual(inner.height - 1)
        await expect(label.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.bottom + 0.5)
        await expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(box.right + 0.5)
        ;(document.activeElement as HTMLElement | null)?.blur()
        await atRest(canvasElement)
        closeCovers(canvasElement)
      })
    },
  },
]

const spoilerTextCases: Case[] = [
  {
    title: 'Spoiler text',
    props: { ...text, gate: true, href: SPOILER_HREF, postId: 'spoil3', spoiler: true },
    check: async ({ canvas, canvasElement, userEvent }) => {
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
      await interact(async () => {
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
        closeCovers(canvasElement)
      })
    },
  },
  {
    title: 'Spoiler text at 360px',
    width: 'narrow',
    props: { ...text, gate: true, href: SPOILER_HREF, postId: 'spoil7', spoiler: true },
    check: async ({ canvasElement }) => {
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
      closeCovers(canvasElement)
    },
  },
]

const linkCoverCases: Case[] = [
  {
    title: 'NSFW link',
    props: {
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
    check: async ({ canvas, canvasElement }) => {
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
  },
  {
    title: 'Spoiler link',
    props: {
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
    check: async ({ canvas, canvasElement }) => {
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
  },
]

const checkNsfwSpoiler: Check = async ({ canvas, canvasElement, userEvent }) => {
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
  await interact(async () => {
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
    closeCovers(canvasElement)
  })
}

/**
 * An NSFW post's picture waits behind Reddit's blur gate: the photo blurred 40px under a dark
 * scrim, with a "View NSFW content" button. The box, corners and edge line are the normal image's.
 * The button is above the card's link, so pressing it reveals the photo and doesn't open the post.
 * Nothing says what the photo shows until it is revealed.
 *
 * @summary an NSFW image post behind a blur and a View button
 */
export const NsfwImage = meta.story({
  name: 'NSFW image',
  beforeEach: clearRequests,
  args: {
    ...base,
    gate: true,
    image: { ...sampleImage('4-3'), src: bust(sampleImage('4-3').src, 'nsfw-image') },
    kind: 'image',
    nsfw: true,
    title: 'Our puppy learned to open the back door',
    community: { href: '/r/DogTraining', name: 'DogTraining', src: sampleAvatar(2) },
    href: NSFW_IMAGE_HREF,
    postId: 'nsfw1',
  },
  decorators: [inColumn],
  play: playCheck(checkNsfwImage),
})

/**
 * A gallery behind an NSFW cover. The cover is the blurred first picture, and nothing of the
 * gallery is requested until the button is pressed. Then the arrows work, focus stays on the
 * button (now "Hide NSFW content"), and pressing it covers the gallery again.
 *
 * @summary an NSFW gallery behind a cover
 */
export const NsfwGallery = meta.story({
  name: 'NSFW gallery',
  beforeEach: clearRequests,
  args: {
    ...base,
    ...mediaProps('gallery'),
    gallery: cardGallery(NSFW_IMAGE_HREF, 'gallery-nsfw'),
    gate: true,
    kind: 'gallery',
    nsfw: true,
  },
  decorators: [inColumn],
  play: playCheck(checkNsfwGallery),
})

/**
 * A Redgifs post, usually NSFW, behind the cover. The clip is portrait (1080 by 1920), so the box is
 * 540px high at every width. The cover is the blurred preview, in the same box the player fills, so
 * the card is the same height before and after the reveal. Nothing of the preview is requested until
 * the button is pressed, and the closed preview isn't rendered, so find in page can't open the cover.
 *
 * @summary a portrait Redgifs embed behind an NSFW cover
 */
export const NsfwRedgifs = meta.story({
  name: 'NSFW Redgifs',
  tags: ['!dev', '!autodocs', '!manifest'],
  beforeEach: clearRequests,
  args: {
    ...base,
    ...mediaProps('redgifs'),
    embed: cardEmbed('redgifs'),
    gate: true,
    href: NSFW_IMAGE_HREF,
    kind: 'embed',
    nsfw: true,
  },
  decorators: [inColumn],
  play: playCheck(checkNsfwRedgifs),
})

/**
 * A spoiler post's picture waits behind the same cover as an NSFW one: the blurred copy, the 60%
 * scrim and a button, here "View spoiler". Pressing it reveals the photo and doesn't open the post,
 * a click elsewhere on the card still does, and the button works from the keyboard. With no
 * blurred copy, a plain dark box sits under the scrim: the sharp file is never a source of the
 * cover and isn't requested before the button is pressed.
 *
 * @summary a spoiler image post behind a blur and a View spoiler button, and one with no blurred copy
 */
export const SpoilerImage = meta.story({
  name: 'Spoiler image',
  beforeEach: clearRequests,
  ...mergedStory(spoilerImageCases),
})

/**
 * A spoiler video shows its poster blurred, not a player: nothing loads or plays until the button
 * is pressed. A spoiler GIF behind the cover is requested and plays only after the button, and
 * pressing it again covers and stops it. A GIF given no size (0 by 0) still shows all of it once
 * revealed: the open box grows to the GIF, so it and its label are never cut off.
 *
 * @summary a spoiler video, a spoiler GIF, and a gated GIF with no size
 */
export const SpoilerVideoAndGif = meta.story({
  name: 'Spoiler video and GIF',
  tags: ['!dev', '!autodocs', '!manifest'],
  beforeEach: clearRequests,
  ...mergedStory(spoilerMediaCases),
})

/**
 * A spoiler text post replaces its preview with an 88px cover and the same button. The words sit
 * inside the closed `<details>`, so nothing shows or reads them first, and no blurred copy of them
 * is drawn. Revealing shows the text. On a 360px screen (328px of content) the cover is still 88px
 * high, with the button centered.
 *
 * @summary a spoiler text post under an 88px cover, on a phone and at 360px
 */
export const SpoilerText = meta.story({
  name: 'Spoiler text',
  beforeEach: clearRequests,
  ...mergedStory(spoilerTextCases),
})

/**
 * A link post's thumbnail is blurred the same way, with no button, for an NSFW post and for a
 * spoiler one. The address stays readable.
 *
 * @summary an NSFW link post and a spoiler link post, each with a blurred thumbnail
 */
export const LinkCovers = meta.story({
  name: 'Link covers',
  beforeEach: clearRequests,
  ...mergedStory(linkCoverCases),
})

/**
 * A post that is NSFW and a spoiler gets one cover and one button, "View NSFW content & spoilers".
 * One press clears both.
 *
 * @summary an NSFW spoiler image post behind one cover and one button
 */
export const NsfwAndSpoiler = meta.story({
  name: 'NSFW and spoiler',
  beforeEach: clearRequests,
  args: {
    ...base,
    ...mediaProps('image'),
    gate: true,
    image: { ...sampleImage('4-3'), src: bust(sampleImage('4-3').src, 'both-image') },
    kind: 'image',
    nsfw: true,
    spoiler: true,
    href: SPOILER_HREF,
    postId: 'spoil5',
  },
  decorators: [inColumn],
  play: playCheck(checkNsfwSpoiler),
})

/** The steps that open, close or play a cover run here, out of the sidebar, so the stories above never leave their named state. */
export const NsfwGalleryReveal = NsfwGallery.extend({
  name: 'NSFW gallery reveals and turns pages',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCheck(checkNsfwGallery, { interactive: true }),
})

export const NsfwRedgifsReveal = NsfwRedgifs.extend({
  name: 'NSFW Redgifs reveals',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCheck(checkNsfwRedgifs, { interactive: true }),
})

export const SpoilerImageReveal = SpoilerImage.extend({
  name: 'Spoiler image reveals',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCases(spoilerImageCases, { interactive: true }),
})

export const SpoilerMediaReveal = SpoilerVideoAndGif.extend({
  name: 'Spoiler video and GIF reveal',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCases(spoilerMediaCases, { interactive: true }),
})

export const SpoilerTextReveal = SpoilerText.extend({
  name: 'Spoiler text reveals',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCases(spoilerTextCases, { interactive: true }),
})

export const NsfwAndSpoilerReveal = NsfwAndSpoiler.extend({
  name: 'NSFW and spoiler reveals',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: playCheck(checkNsfwSpoiler, { interactive: true }),
})
