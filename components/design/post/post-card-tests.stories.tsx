import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostCard } from '@/components/design/post/post-card'
import { VotePost } from '@/components/design/post/vote'
import { REDGIFS } from '@/components/design/story/embed-players'
import { isAnchored } from '@/components/design/story/menu-play'
import { boxOf, byTheme, expectTapArea, hoverWithMouse } from '@/components/design/story/play'
import {
  NSFW_IMAGE_HREF,
  atRest,
  base,
  closeMenus,
  bust,
  cardEmbed,
  clearRequests,
  closeCovers,
  expectNotRequested,
  hitAt,
  hitOnPicture,
  join,
  mediaHolder,
  mediaProps,
  playEmbed,
  recordClicks,
  requested,
  text,
  type Check,
  inColumn,
  playCheck,
  remountable,
} from '@/components/design/story/post-card-kit'
import { remountStory } from '@/components/design/story/remount'
import {
  sampleAvatar,
  sampleImage,
  sampleVideo,
  ratioOf,
} from '@/components/design/story/sample-media'
import { Action } from '@/components/design/ui/action'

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

const meta = preview.meta({
  title: 'Tests/Post card',
  tags: ['!dev', '!autodocs', '!manifest'],
  component: PostCard,
  parameters: { layout: 'fullscreen' },
})

const checkColors: Check = async ({ canvas, canvasElement }) => {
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
}

/** Where a click at the middle of the control lands: inside the control, not on the card's link. */
const expectReachable: Check = async ({ canvas, canvasElement }) => {
  for (const control of [
    canvas.getByRole('button', { name: /^Upvote/ }),
    canvas.getByRole('button', { name: /^Downvote/ }),
    canvas.getByRole('button', { name: /^Save/ }),
  ]) {
    const box = control.getBoundingClientRect()
    const hit = canvasElement.ownerDocument.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    )
    await expect(control.contains(hit)).toBe(true)
  }
}

const checkClickable: Check = async ({ canvas, canvasElement, userEvent }) => {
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
  // On a phone the open sheet and its scrim cover the page, so a tap on the link reaches the scrim
  // and never the link.
  if (!isAnchored()) {
    const link = canvas.getByRole('link', { name: '84 comments' })
    const rect = link.getBoundingClientRect()
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)!
    await expect(hit.closest('[popover]')).not.toBeNull()
    await expect(link.contains(hit)).toBe(false)
  }
  closeMenus()
  await userEvent.click(canvas.getByRole('link', { name: '84 comments' }))
  await expect(reached).toEqual(['button:Save', 'button:More', `link:${base.href}`])
}

const checkKeyboard: Check = async ({ canvas, canvasElement, userEvent }) => {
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
}

const checkRevealed: Check = async ({ canvas, canvasElement, userEvent }) => {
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
}

const checkLazy: Check = async ({ canvas, canvasElement, userEvent }) => {
  await expectNotRequested(/probe=lazy-/)
  await userEvent.click(canvas.getByText('View spoiler'))
  await waitFor(() => expect(requested(/probe=lazy-image/)).toHaveLength(1))
  await expect(canvasElement.querySelector('details')!.open).toBe(true)
  closeCovers(canvasElement)
}

const checkPlaying: Check = async ({ canvas, canvasElement, userEvent }) => {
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
  remountStory()
  await waitFor(() => expect(canvasElement.querySelector('iframe')).toBeNull())
  await expect(canvasElement.querySelector('details')!.open).toBe(false)
}

/**
 * Colors in light and dark: title, text, quiet text, and the card.
 *
 * @summary the text post's colors in both themes
 */
export const Colors = meta.story({
  name: 'Colors',
  args: { ...base, ...text },
  decorators: [inColumn],
  play: playCheck(checkColors),
})

/**
 * The card is one link, and its buttons work on top of it. A click on empty card space opens the
 * post; a click on the community, Join, "...", the vote arrows, comments, Save or Share does its
 * own thing.
 *
 * @summary the card link and its buttons are all clickable
 */
export const Clickable = meta.story({
  name: 'Clickable',
  args: { ...base, ...text, join },
  decorators: [inColumn],
  play: playCheck(checkClickable),
})

/**
 * A page puts the vote pill and Save button in forms, so they post without JavaScript. The
 * forms add no box of their own: a click on either arrow or on Save reaches that button and not
 * the card's link underneath.
 *
 * @summary the vote arrows and Save stay clickable inside forms
 */
export const InForms = meta.story({
  name: 'Vote and Save in forms',
  args: {
    ...base,
    ...text,
    save: (
      <form>
        <Action aria-label="Save" icon="saved" label="Save" place="post" type="submit" />
      </form>
    ),
    vote: (
      <form>
        <VotePost count="1.2K" score={1204} vote="none" />
      </form>
    ),
  },
  decorators: [inColumn],
  play: playCheck(expectReachable),
})

/**
 * The tab order follows the page: community, Join, "...", the title, the vote arrows, comments,
 * Save and Share. Focus shows a ring around the whole card, and the card fills as it does on hover.
 *
 * @summary the keyboard order and focus ring
 */
export const Keyboard = meta.story({
  name: 'Keyboard',
  args: { ...base, ...text, join },
  decorators: [inColumn],
  play: playCheck(checkKeyboard),
})

/**
 * Pressing "View NSFW content" reveals the photo as any image shows, with its description, and
 * doesn't open the post. The story starts closed, presses the button, and ends covered again.
 *
 * @summary an NSFW image post after the button is pressed, then covered again
 */
export const NsfwImageRevealed = meta.story({
  name: 'NSFW image reveal',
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
  play: playCheck(checkRevealed),
})

/**
 * The gate holds back whatever the player slot puts in `<details>`, but only media that waits to be
 * seen: a lazy image, `preload="none"`, a lazy frame. This story's player is a probe made here, not
 * a sample, and loads a lazy picture and a lazy frame on sight. Neither is requested before the
 * button is pressed, and the picture is requested right after.
 *
 * @summary the closed gate requests nothing a player marks lazy
 */
export const SpoilerLazyPlayer = meta.story({
  name: 'Spoiler lazy player',
  beforeEach: clearRequests,
  args: {
    ...base,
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
  decorators: [inColumn],
  play: playCheck(checkLazy),
})

/**
 * After the reveal, a tap on the preview loads the player in place and doesn't open the post. The
 * story ends back on the cover.
 *
 * @summary an NSFW embed revealed, then played, then covered again
 */
export const RedgifsNsfwPlaying = meta.story({
  name: 'Redgifs NSFW plays in place',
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
  decorators: [remountable, inColumn],
  play: playCheck(checkPlaying),
})
