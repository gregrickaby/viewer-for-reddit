import { expect, waitFor, within } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CompactPostCard } from '@/components/design/post/compact-post-card'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  interact,
  withMoves,
} from '@/components/design/story/play'
import {
  LONG_TITLE,
  CardPlayer,
  base,
  bust,
  cardEmbed,
  cardGallery,
  cardGif,
  clearRequests,
  expectNotRequested,
  requested,
  inColumn,
  isWide,
  mediaProps,
  moreFor,
  type Canvas,
} from '@/components/design/story/post-card-kit'
import {
  ratioOf,
  sampleBigBuckBunny,
  sampleImage,
  sampleThumbnail,
  sampleThumbnailBlurred,
  sampleVideo,
} from '@/components/design/story/sample-media'

const meta = preview.meta({
  title: 'Organisms/Compact post card',
  component: CompactPostCard,
  parameters: { layout: 'fullscreen' },
  decorators: [inColumn],
})

const TEXT_1 = ['rgb(24, 28, 31)', 'rgb(238, 241, 243)'] as const
const NSFW = ['rgb(178, 0, 127)', 'rgb(253, 174, 218)'] as const
const FOCUS = ['rgb(1, 102, 141)', 'rgb(2, 185, 251)'] as const
const FILL = ['rgb(229, 235, 238)', 'rgb(42, 50, 54)'] as const

const VIDEO_TITLE = 'Bumblebee working the flowers'
const IMAGE = sampleImage('4-3')

/** The 4:3 photo's small copy, a separate address so a check can tell the thumbnail from the full picture. */
function imageThumb(token: string) {
  return { blurred: IMAGE.blurred, src: bust(IMAGE.src, token) }
}

function imagePost(token: string) {
  return {
    ...base,
    ...mediaProps('image'),
    image: { ...IMAGE, src: bust(IMAGE.src, `${token}-full`) },
    kind: 'image',
    thumb: imageThumb(`${token}-thumb`),
  } as const
}

const video = sampleVideo('16-9')

function videoPost(token: string) {
  return {
    ...base,
    ...mediaProps('video'),
    duration: '0:37',
    kind: 'video',
    poster: bust(video.poster, `${token}-poster`),
    thumb: { blurred: video.blurred, src: bust(video.poster, `${token}-thumb`) },
    video: {
      blurred: video.blurred,
      height: ratioOf('16-9').height,
      player: <CardPlayer label={VIDEO_TITLE} lazy ratio="16-9" />,
      width: ratioOf('16-9').width,
    },
  } as const
}

interface Shape {
  /** What the expand button is: closed, open, or dimmed with nothing to open. */
  expand: 'closed' | 'open' | 'disabled'
  /** A picture in the box, or the text-post placeholder. */
  box: 'picture' | 'placeholder'
}

/**
 * reddit.com's compact row at the width it is shown: the picture 104x78 at the start from
 * 768px and 84x63 at the end under it, a 42x32 expand button in the action row's first
 * place, 4px before the vote, and 20px title lines.
 */
async function expectRow(canvasElement: HTMLElement, { box, expand }: Shape) {
  const wide = isWide()
  const card = canvasElement.querySelector('article')!
  const title = card.querySelector('h2')!
  const thumbnail = card.querySelector<HTMLElement>('[data-thumbnail]')!
  const button = card.querySelector<HTMLElement>('[data-expand]')!
  const footer = card.querySelector('footer')!
  const vote = footer.firstElementChild!

  await expect(getComputedStyle(title).fontWeight).toBe('600')
  await expect(getComputedStyle(title).fontSize).toBe(wide ? '16px' : '14px')
  await expect(getComputedStyle(title).lineHeight).toBe('20px')
  await expect(getComputedStyle(title).color).toBe(byTheme(TEXT_1[0], TEXT_1[1]))

  if (box === 'placeholder' && !wide) {
    // Phones leave the box out when a post has no picture, as reddit.com does.
    await expect(getComputedStyle(thumbnail).display).toBe('none')
  } else {
    await expect(boxOf(thumbnail)).toEqual(
      wide ? { width: 104, height: 78 } : { width: 84, height: 63 },
    )
    const t = thumbnail.getBoundingClientRect()
    const h = title.getBoundingClientRect()
    const c = card.getBoundingClientRect()
    if (wide) {
      // At the start of the row, 4px below its top, 16px before the text.
      await expect(Math.round(h.left - t.right)).toBe(16)
      await expect(Math.round(t.top - c.top)).toBe(4)
    } else {
      // At the end of the title, 8px after it and 16px from the row's edge.
      await expect(Math.round(t.left - h.right)).toBe(8)
      await expect(Math.round(c.right - t.right)).toBe(16)
    }
  }

  await expect(boxOf(button)).toEqual({ width: 42, height: 32 })
  await expect(Math.round(button.getBoundingClientRect().left)).toBe(
    Math.round(title.getBoundingClientRect().left),
  )
  await expect(
    Math.round(vote.getBoundingClientRect().left - button.getBoundingClientRect().right),
  ).toBe(4)
  await expect(boxOf(vote).height).toBe(32)
  if (expand === 'disabled') {
    await expect(button.tagName).toBe('SPAN')
    await expect(button).toHaveAttribute('aria-hidden', 'true')
  } else {
    await expectTapArea(button)
  }
  // Open, the X wears a 2px ring inside its edge, in the focus ring color.
  const ring = getComputedStyle(button)
  await expect(ring.outlineStyle).toBe(expand === 'open' ? 'solid' : 'none')
  if (expand === 'open') {
    await expect(ring.outlineWidth).toBe('2px')
    await expect(ring.outlineOffset).toBe('-2px')
    await expect(ring.outlineColor).toBe(byTheme(FOCUS[0], FOCUS[1]))
  }
  // The community picture is 16px, as on reddit.com.
  await expect(boxOf(card.querySelector('header img, header svg')!)).toEqual({
    width: 16,
    height: 16,
  })
  if (expand !== 'disabled') {
    const fill = getComputedStyle(button).backgroundColor
    await expect(fill).toBe(byTheme(FILL[0], FILL[1]))
  }
}

async function expectActions(canvas: Canvas) {
  const comments = canvas.getByRole('link', { name: '84 comments' })
  await expect(boxOf(comments).height).toBe(32)
  for (const name of ['Save', 'Share']) {
    await expect(boxOf(canvas.getByRole('button', { name })).height).toBe(32)
  }
  await expect(canvas.getByRole('button', { name: 'More' })).toBeVisible()
}

/**
 * A link post: the page's picture with its site in a pill on the corner, and the expand button
 * dimmed, because a link has nothing to open.
 *
 * @summary a compact link post
 */
export const LinkPost = meta.story({
  name: 'Link',
  args: {
    ...base,
    kind: 'link',
    thumb: undefined,
    thumbnail: sampleThumbnail(1),
    title: 'The state of the Rust compiler in 2026',
    url: 'https://www.example.com/rust-compiler-2026',
  },
  play: async ({ canvas, canvasElement }) => {
    await expectRow(canvasElement, { box: 'picture', expand: 'disabled' })
    await expectActions(canvas)
    const box = canvasElement.querySelector('[data-thumbnail]')!
    await expect(box).toHaveTextContent('example.com')
    await expect(box.closest('a')).toHaveAttribute(
      'href',
      'https://www.example.com/rust-compiler-2026',
    )
  },
})

/**
 * An image post, closed. The row shows a small copy of the picture and no badge. The full
 * picture sits in a closed disclosure and is not requested until the button opens it.
 *
 * @summary a compact image post
 */
export const ImagePost = meta.story({
  name: 'Image',
  args: imagePost('closed'),
  beforeEach: clearRequests,
  play: async ({ canvas, canvasElement }) => {
    await expectRow(canvasElement, { box: 'picture', expand: 'closed' })
    await expectActions(canvas)
    const summary = canvasElement.querySelector('summary')!
    await expect(summary).toHaveTextContent('Expand post')
    await expect(canvasElement.querySelector('details')!.open).toBe(false)
    await expect(canvasElement.querySelector('[data-thumbnail] [class*="badge"]')).toBeNull()
    await expectNotRequested(/probe=closed-full/)
    await expectApprovedLook(canvasElement, 'compact-card-image', { forcedStates: false })
  },
})

/**
 * A video post with its length in the pill. The player is in the closed disclosure with no
 * poster and nothing preloaded.
 *
 * @summary a compact video post with a duration
 */
export const VideoPost = meta.story({
  name: 'Video',
  args: videoPost('closed'),
  beforeEach: clearRequests,
  play: async ({ canvas, canvasElement }) => {
    await expectRow(canvasElement, { box: 'picture', expand: 'closed' })
    await expectActions(canvas)
    await expect(canvasElement.querySelector('[data-thumbnail]')).toHaveTextContent('0:37')
    const player = canvasElement.querySelector('video')!
    await expect(player.paused).toBe(true)
    await expect(player.getAttribute('preload')).toBe('none')
    await expect(player.hasAttribute('poster')).toBe(false)
    await expect(canvasElement.querySelector('details')!.open).toBe(false)
    // The large picture is a background that is requested when the row opens, not before.
    await expectNotRequested(/probe=closed-poster/)
    await expectApprovedLook(canvasElement, 'compact-card-video', { forcedStates: false })
  },
})

/**
 * A text post: the text-post icon in a filled box, from 768px. A phone leaves the box out, as
 * reddit.com does. The expand button is dimmed.
 *
 * @summary a compact text post with no picture
 */
export const TextPost = meta.story({
  name: 'Text',
  args: { ...base, kind: 'text' },
  play: async ({ canvas, canvasElement }) => {
    await expectRow(canvasElement, { box: 'placeholder', expand: 'disabled' })
    await expectActions(canvas)
    await expect(canvasElement.querySelector('[data-thumbnail] img')).toBeNull()
    await expect(canvasElement.querySelector('[data-thumbnail] svg')).not.toBeNull()
    await expectApprovedLook(canvasElement, 'compact-card-text', { forcedStates: false })
  },
})

/**
 * On a community's own page the row names its author in place of the community: the author's
 * 16px round picture (the person icon when there is no picture) and `u/name`, linked to the
 * profile. Pass `author` instead of `community`; the types allow only one.
 *
 * @summary a compact post that names its author in place of the community
 */
export const AuthorPost = meta.story({
  name: 'Author',
  args: {
    ...base,
    community: undefined,
    author: { href: '/user/fernfan', name: 'fernfan' },
    kind: 'text',
  },
  play: async ({ canvas, canvasElement }) => {
    const header = canvasElement.querySelector('header')!
    const link = canvas.getByRole('link', { name: 'u/fernfan' })
    await expect(link).toHaveAttribute('href', '/user/fernfan')
    await expect(header.contains(link)).toBe(true)
    await expect(header.textContent).not.toContain('r/')
    await expect(boxOf(link).height).toBe(24)
    await expect(boxOf(link.querySelector('svg, img')!.parentElement!)).toEqual({
      width: 16,
      height: 16,
    })
    await expect(canvasElement.querySelector('header img')).toBeNull()
    await expectActions(canvas)
    await expectApprovedLook(canvasElement, 'compact-card-author', { forcedStates: false })
  },
})

const NSFW_ROW = {
  ...base,
  ...mediaProps('image'),
  gate: true,
  image: { ...IMAGE, src: bust(IMAGE.src, 'nsfw-full') },
  kind: 'image',
  more: moreFor('nsfw1'),
  nsfw: true,
  postId: 'nsfw1',
  thumb: imageThumb('nsfw-thumb'),
} as const

const SPOILER_ROW = {
  ...base,
  gate: true,
  kind: 'link',
  more: moreFor('spoiler1'),
  postId: 'spoiler1',
  spoiler: true,
  thumbnail: bust(sampleThumbnail(1), 'spoiler-link'),
  thumbnailBlurred: sampleThumbnailBlurred(1),
  title: 'Is this a spoiler? (no spoilers, please)',
  url: 'https://www.example.com/finale',
} as const

/** The rows of a story that shows several, each wrapped so a check can tell them apart. */
function rowsOf(canvasElement: HTMLElement) {
  return [...canvasElement.querySelectorAll<HTMLElement>('[data-row]')]
}

/**
 * Two covered rows. In the NSFW post the mark sits under the title, and the picture is a blurred
 * copy under a dark scrim, never the sharp file. The picture in the disclosure stays behind its
 * own cover. The spoiler post has the Spoiler tag under the title, and a covered picture.
 *
 * @summary compact NSFW and spoiler posts
 */
export const NsfwPost = meta.story({
  name: 'NSFW and spoiler',
  render: () => (
    <>
      <div data-row>
        <CompactPostCard {...NSFW_ROW} />
      </div>
      <div data-row>
        <CompactPostCard {...SPOILER_ROW} />
      </div>
    </>
  ),
  beforeEach: clearRequests,
  play: async ({ canvasElement }) => {
    const [nsfw, spoiler] = rowsOf(canvasElement) as [HTMLElement, HTMLElement]

    await expectRow(nsfw, { box: 'picture', expand: 'closed' })
    const mark = nsfw.querySelector('article p')!
    await expect(mark).toHaveTextContent('NSFW')
    await expect(getComputedStyle(mark.firstElementChild!).color).toBe(byTheme(NSFW[0], NSFW[1]))
    await expect(nsfw.querySelector('[data-thumbnail] img[src*="nsfw-thumb"]')).toBeNull()
    await expectNotRequested(/probe=nsfw-(thumb|full)/)

    await expectRow(spoiler, { box: 'picture', expand: 'disabled' })
    await expect(spoiler.querySelector('article p')).toHaveTextContent('Spoiler')
    await expectNotRequested(/probe=spoiler-link/)
  },
})

/**
 * A long title wraps to as many 20px lines as it needs, and the picture and the action row
 * hold their places.
 *
 * @summary a compact post with a long title
 */
export const LongTitle = meta.story({
  name: 'Long title',
  args: { ...imagePost('long'), title: LONG_TITLE },
  play: async ({ canvas, canvasElement }) => {
    await expectRow(canvasElement, { box: 'picture', expand: 'closed' })
    await expectActions(canvas)
    const title = canvasElement.querySelector('h2')!
    await expect(boxOf(title).height).toBeGreaterThan(40)
    await expect(boxOf(title).height % 20).toBe(0)
    const card = canvasElement.querySelector('article')!
    await expect(card.scrollWidth).toBeLessThanOrEqual(card.clientWidth)
  },
})

/** What an open image row shows: the picture under the action row, in the text column. */
async function expectOpenImage(canvasElement: HTMLElement) {
  const card = canvasElement.querySelector('article')!
  const details = card.querySelector('details')!
  await expect(details.open).toBe(true)
  await expect(card.querySelector('summary')).toHaveTextContent('Collapse post')
  const picture = card.querySelector<HTMLImageElement>(`img[alt="${IMAGE.alt}"]`)!
  await expect(picture).toBeVisible()
  const footer = card.querySelector('footer')!
  const title = card.querySelector('h2')!
  await expect(picture.getBoundingClientRect().top).toBeGreaterThan(
    footer.getBoundingClientRect().bottom,
  )
  if (isWide()) {
    const box = picture.closest<HTMLElement>('[class*="media"]')!
    await expect(Math.round(box.getBoundingClientRect().left)).toBe(
      Math.round(title.getBoundingClientRect().left),
    )
  }
}

/**
 * An image row that opens on render: the button is an X, and the picture sits under the action
 * row in the text column.
 *
 * @summary a compact image post, expanded
 */
export const ExpandedImage = meta.story({
  name: 'Expanded image',
  args: { ...imagePost('open'), expanded: true },
  play: async ({ canvasElement }) => {
    await expectRow(canvasElement, { box: 'picture', expand: 'open' })
    await expectOpenImage(canvasElement)
    await expectApprovedLook(canvasElement, 'compact-card-expanded', { forcedStates: false })
  },
})

/**
 * A video row that opens on render. The player shows its poster and waits: nothing plays until
 * the reader presses play.
 *
 * @summary a compact video post, expanded
 */
export const ExpandedVideo = meta.story({
  name: 'Expanded video',
  args: { ...videoPost('open'), expanded: true },
  beforeEach: clearRequests,
  play: async ({ canvasElement }) => {
    await expectRow(canvasElement, { box: 'picture', expand: 'open' })
    const card = canvasElement.querySelector('article')!
    await expect(card.querySelector('details')!.open).toBe(true)
    const player = card.querySelector('video')!
    await expect(player).toBeVisible()
    await expect(player.paused).toBe(true)
    await expect(player.autoplay).toBe(false)
    // The opened player shows its picture, requested now and not while the row was closed.
    await waitFor(() => expect(requested(/probe=open-poster/).length).toBeGreaterThan(0))
    await expect(getComputedStyle(player).backgroundImage).toContain('probe=open-poster')
    await expect(player.getBoundingClientRect().top).toBeGreaterThan(
      card.querySelector('footer')!.getBoundingClientRect().bottom,
    )
  },
})

const GALLERY_ROW = {
  ...base,
  ...mediaProps('gallery'),
  gallery: cardGallery(base.href, 'compact'),
  galleryCount: 4,
  kind: 'gallery',
  more: moreFor('gallery1'),
  postId: 'gallery1',
  thumb: { blurred: sampleImage('3-4').blurred, src: sampleImage('3-4').src },
} as const

const GIF_ROW = {
  ...base,
  ...mediaProps('gif'),
  gif: cardGif('16-9'),
  kind: 'gif',
  more: moreFor('gif1'),
  postId: 'gif1',
  thumb: { blurred: sampleVideo('16-9').blurred, src: sampleVideo('16-9').poster },
} as const

const EMBED_ROW = {
  ...base,
  ...mediaProps('youtube'),
  embed: cardEmbed('youtube'),
  kind: 'embed',
  more: moreFor('embed1'),
  postId: 'embed1',
  thumb: { blurred: sampleBigBuckBunny().blurred, src: sampleBigBuckBunny().src },
} as const

/**
 * Three closed rows. The gallery post shows its first picture with the gallery icon and the count
 * in the pill. The GIF post shows the clip's still with no badge; its clip autoplays muted once
 * the row opens. The embed post, such as a YouTube video, keeps the preview and its play button
 * in the closed disclosure.
 *
 * @summary compact gallery, GIF and embed posts
 */
export const GalleryPost = meta.story({
  name: 'Gallery, GIF and embed',
  render: () => (
    <>
      <div data-row>
        <CompactPostCard {...GALLERY_ROW} />
      </div>
      <div data-row>
        <CompactPostCard {...GIF_ROW} />
      </div>
      <div data-row>
        <CompactPostCard {...EMBED_ROW} />
      </div>
    </>
  ),
  play: async ({ canvasElement }) => {
    const [gallery, gif, embed] = rowsOf(canvasElement) as [HTMLElement, HTMLElement, HTMLElement]

    await expectRow(gallery, { box: 'picture', expand: 'closed' })
    await expectActions(within(gallery))
    const pill = gallery.querySelector('[data-thumbnail] span[aria-hidden="true"]')!
    await expect(pill).toHaveTextContent('4')
    await expect(pill.firstElementChild!.tagName.toLowerCase()).toBe('svg')

    await expectRow(gif, { box: 'picture', expand: 'closed' })
    await expectActions(within(gif))
    await expect(gif.querySelector('[data-thumbnail] [class*="badge"]')).toBeNull()
    await expect(gif.querySelector('details')!.open).toBe(false)
    await expect(gif.querySelector('summary')).toHaveTextContent('Expand post')

    await expectRow(embed, { box: 'picture', expand: 'closed' })
    await expectActions(within(embed))
    await expect(embed.querySelector('details')!.open).toBe(false)
    await expect(embed.querySelector('summary')).toHaveTextContent('Expand post')
  },
})

/**
 * A removed post keeps its title and action row. Its box holds the placeholder, never the
 * picture, and it has no media and nothing to open: the expand button is dimmed.
 *
 * @summary a compact removed post
 */
export const RemovedPost = meta.story({
  name: 'Removed',
  args: { ...imagePost('removed'), removal: 'removed' },
  beforeEach: clearRequests,
  play: async ({ canvas, canvasElement }) => {
    await expectRow(canvasElement, { box: 'picture', expand: 'disabled' })
    await expectActions(canvas)
    await expect(canvasElement.querySelector('details')).toBeNull()
    await expect(canvasElement.querySelector('[data-thumbnail] img')).toBeNull()
    await expectNotRequested(/probe=removed-(thumb|full)/)
  },
})

/**
 * A video behind a cover (NSFW with blurring, or a spoiler). The box holds a blurred copy, and
 * the opened row shows the cover, not the player: no poster is set and none is requested.
 *
 * @summary a compact gated video post
 */
export const GatedVideo = meta.story({
  name: 'Gated video',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    ...videoPost('gated'),
    gate: true,
    nsfw: true,
    poster: undefined,
    thumb: { blurred: video.blurred, src: bust(video.poster, 'gated-thumb') },
  },
  beforeEach: clearRequests,
  play: async ({ canvasElement }) => {
    await expectRow(canvasElement, { box: 'picture', expand: 'closed' })
    const card = canvasElement.querySelector('article')!
    const panel = card.querySelector<HTMLElement>('[id^="post-media-"]')!
    await expect(panel.style.getPropertyValue('--poster')).toBe('')
    const player = panel.querySelector('video')!
    await expect(player.hasAttribute('poster')).toBe(false)
    await expect(player.getAttribute('preload')).toBe('none')
    await expect(player.closest('details')!.open).toBe(false)
    await expectNotRequested(/probe=gated-(thumb|poster)/)
  },
})

/** The steps that change the screen run here, out of the sidebar, so the stories above never leave their named state. */
export const ImageOpens = ImagePost.extend({
  name: 'Image opens and closes',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async ({ canvasElement, userEvent }) => {
    await expectRow(canvasElement, { box: 'picture', expand: 'closed' })
    const summary = canvasElement.querySelector('summary')!
    await interact(async () => {
      await userEvent.click(summary)
      await expectOpenImage(canvasElement)
      await userEvent.click(summary)
      await expect(canvasElement.querySelector('details')!.open).toBe(false)
      await expect(summary).toHaveTextContent('Expand post')
    })
  }),
})

/**
 * Held with a finger, and while its menu is open: gray with a thin edge and 16px corners, a
 * little smaller unless motion is reduced.
 *
 * @summary a compact post being held
 */
export const Held = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: {
    ...imagePost('held'),
    more: (
      <button popoverTarget="held-menu" type="button">
        More
      </button>
    ),
  },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector('article')!
    await expect(card).toHaveAttribute('data-holdable')
    card.setAttribute('data-held', '')
    const style = getComputedStyle(card)
    await expect(style.borderTopLeftRadius).toBe('16px')
    await expect(style.backgroundColor).toBe(byTheme('rgb(246, 248, 249)', 'rgb(24, 28, 31)'))
    await expect(style.boxShadow).toContain('inset')
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    await expect(style.scale).toBe(still ? 'none' : '0.98')
  },
})
