import { type ComponentProps, type ComponentType } from 'react'
import { expect, waitFor, within } from 'storybook/test'

import { Gallery, type GalleryItem } from '@/components/design/media/gallery'
import { GifMedia } from '@/components/design/media/gif-media'
import { VideoPlayer } from '@/components/design/media/video-player'
import { EmbedPreview, type EmbedPlayer } from '@/components/design/post/embed-preview'
import { PostCard } from '@/components/design/post/post-card'
import { PostMenu } from '@/components/design/post/post-menu'
import { VotePost } from '@/components/design/post/vote'
import { REDGIFS, YOUTUBE } from '@/components/design/story/embed-players'
import {
  boxOf,
  comparesLooks,
  expectApprovedLook,
  expectTapArea,
  setInteractive,
} from '@/components/design/story/play'
import columns from '@/components/design/story/post-card-column.module.css'
import { Remountable } from '@/components/design/story/remount'
import {
  SAMPLE_CAPTIONS,
  sampleAvatar,
  sampleBigBuckBunny,
  ratioOf,
  sampleImage,
  sampleRedgifsBlurred,
  type RatioKey,
  sampleThumbnail,
  sampleVideo,
} from '@/components/design/story/sample-media'
import { Action } from '@/components/design/ui/action'
import { Button } from '@/components/design/ui/button'

/** The queries a story's `canvas` offers. */
export type Canvas = ReturnType<typeof within>

type PostCardProps = ComponentProps<typeof PostCard>

/** The user events a check needs, which every story's own `userEvent` offers. */
interface Interactions {
  click: (element: Element) => Promise<unknown>
  tab: () => Promise<unknown>
}

/** What a case's check gets: the queries and the root of its own card, and the card's id. */
interface CaseContext {
  canvas: Canvas
  canvasElement: HTMLElement
  postId: string
  /** The card's own title, which differs from the shared one when the case sets it. */
  postTitle: string
  userEvent: Interactions
}

/** One card in a story: its heading, its props over the shared base, and what the story asserts about it. */
export interface Case {
  title: string
  props: Partial<PostCardProps>
  /** A 360px or 320px column in place of the feed column. */
  width?: 'narrow' | 'narrowest'
  /** The card loads a player when pressed, so its check puts it back with `remountStory`. */
  remount?: boolean
  check: (context: CaseContext) => Promise<void>
}

function postIdOf(item: Case, index: number, many: boolean) {
  return item.props.postId ?? (many ? `${base.postId}-${index}` : base.postId)
}

/**
 * Draws each case as a card in its own column, under a short heading when there is more than
 * one. Every card gets an id of its own, and a repeated id throws, so the page never has two.
 */
function Cases({ cases }: { cases: Case[] }) {
  const many = cases.length > 1
  const ids = cases.map((item, index) => postIdOf(item, index, many))
  const repeated = ids.find((id, index) => ids.indexOf(id) !== index)
  if (repeated) throw new Error(`Two cards share the id "${repeated}"`)
  return (
    <>
      {cases.map((item, index) => {
        const card = (
          <PostCard
            {...({
              ...base,
              more: moreFor(ids[index]!),
              ...item.props,
              postId: ids[index],
            } as PostCardProps)}
          />
        )
        const wrapped = item.remount ? <Remountable>{card}</Remountable> : card
        return (
          <section key={item.title}>
            {many ? <h2 className={columns.heading}>{item.title}</h2> : null}
            <div data-case>
              <div className={columns.column}>
                {item.width ? <div className={columns[item.width]}>{wrapped}</div> : wrapped}
              </div>
            </div>
          </section>
        )
      })}
    </>
  )
}

/** Closes every open menu, which sits over the page in the top layer and would catch the next tap. */
export function closeMenus() {
  for (const panel of document.querySelectorAll<HTMLElement>(':popover-open')) panel.hidePopover()
}

/** Puts back what a check moved: the focus, every scrolled box such as a gallery's strip, and the page. */
function putBack(root: HTMLElement) {
  closeMenus()
  ;(document.activeElement as HTMLElement | null)?.blur()
  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    if (element.scrollLeft || element.scrollTop) {
      element.scrollTo({ behavior: 'instant', left: 0, top: 0 })
    }
  }
  window.scrollTo({ behavior: 'instant', left: 0, top: 0 })
}

export type Check = (context: CaseContext) => Promise<void>

/** Runs one check on its card's root, then puts back what it moved. */
async function runCheck(check: Check, context: CaseContext, root: HTMLElement) {
  try {
    await check(context)
  } finally {
    putBack(root)
  }
}

interface PlayContext {
  canvasElement: HTMLElement
  userEvent: Interactions
}

/**
 * The play function of a story that shows one card, alone in the story. With `interactive`, the
 * steps a check gives to `interact` run too.
 */
export function playCheck(check: Check, { interactive: moves = false } = {}) {
  return async ({
    args,
    canvas,
    canvasElement,
    userEvent,
  }: PlayContext & { args: Partial<PostCardProps>; canvas: Canvas }) => {
    setInteractive(moves)
    try {
      await runCheck(
        check,
        {
          canvas,
          canvasElement,
          postId: args.postId ?? base.postId,
          postTitle: args.title ?? base.title,
          userEvent,
        },
        canvasElement,
      )
    } finally {
      setInteractive(false)
    }
  }
}

/** The play function of a story that shows several cases, each against its own card. */
export function playCases(cases: Case[], { interactive: moves = false } = {}) {
  return async ({ canvasElement, userEvent }: PlayContext) => {
    const roots = [...canvasElement.querySelectorAll<HTMLElement>('[data-case]')]
    await expect(roots).toHaveLength(cases.length)
    const many = cases.length > 1
    setInteractive(moves)
    try {
      for (const [index, item] of cases.entries()) {
        const root = roots[index]!
        // A tap or a pointer test only reaches what is on screen, as it did when the card was alone on the page.
        root.scrollIntoView({ block: 'start' })
        try {
          await runCheck(
            item.check,
            {
              canvas: within(root),
              canvasElement: root,
              postId: postIdOf(item, index, many),
              postTitle: item.props.title ?? base.title,
              userEvent,
            },
            root,
          )
        } catch (error) {
          if (many && error instanceof Error) error.message = `${item.title}: ${error.message}`
          throw error
        }
      }
    } finally {
      setInteractive(false)
      putBack(canvasElement)
    }
  }
}

/** The feed's column around a story that shows one card. */
export function inColumn(Story: ComponentType) {
  return (
    <div className={columns.column}>
      <Story />
    </div>
  )
}

/** Holds a story's card so its check can mount it again, as it first rendered. */
export function remountable(Story: ComponentType) {
  return (
    <Remountable>
      <Story />
    </Remountable>
  )
}

/** A story that shows several cases, each in its own column: Controls and the code example are off. */
export function mergedStory(cases: Case[]) {
  return {
    parameters: { controls: { disable: true }, docs: { canvas: { sourceState: 'none' as const } } },
    render: () => <Cases cases={cases} />,
    play: playCases(cases),
  }
}

/** Forgets the files requested so far, so a story's request checks start from its own render. */
export function clearRequests() {
  since = performance.now()
  performance.setResourceTimingBufferSize(1000)
}

let since = 0

/** The "..." menu for a card: every row, with handlers that do nothing, and an id from the post's. */
export function moreFor(postId: string) {
  return (
    <PostMenu
      copyMarkdown={{ onClick: noop }}
      follow={{ following: false, onClick: noop }}
      hide={{ onClick: noop }}
      openOnReddit={`https://www.reddit.com/comments/${postId}/`}
      postId={postId}
      report={{ onClick: noop }}
    />
  )
}

function noop() {}

export const slots = {
  save: <Action aria-label="Save" icon="saved" label="Save" place="post" />,
  share: <Action aria-label="Share" icon="share" label="Share" place="post" />,
  vote: <VotePost count="1.2K" score={1204} vote="none" />,
}

export const join = (
  <Button size="xs" variant="primary">
    Join
  </Button>
)

/** The sample communities, by name: the ones a card's media fits, and the originals a crosspost shares from. */
export const COMMUNITIES = {
  Aquariums: { href: '/r/Aquariums', name: 'Aquariums', src: sampleAvatar(3) },
  Bumblebees: { href: '/r/Bumblebees', name: 'Bumblebees' },
  ChristmasTrees: { href: '/r/ChristmasTrees', name: 'ChristmasTrees' },
  DogPhotos: { href: '/r/DogPhotos', name: 'DogPhotos' },
  DogTraining: { href: '/r/DogTraining', name: 'DogTraining', src: sampleAvatar(2) },
  FjordViews: { href: '/r/FjordViews', name: 'FjordViews', src: sampleAvatar(4) },
  Insects: { href: '/r/Insects', name: 'Insects' },
  Movies: { href: '/r/Movies', name: 'Movies' },
  NatureGifs: { href: '/r/NatureGifs', name: 'NatureGifs' },
  Photography: { href: '/r/Photography', name: 'Photography', src: sampleAvatar(4) },
  PugLife: { href: '/r/PugLife', name: 'PugLife', src: sampleAvatar(1) },
  ShortFilms: { href: '/r/ShortFilms', name: 'ShortFilms' },
  TravelPhotos: { href: '/r/TravelPhotos', name: 'TravelPhotos' },
  WinterWaterfalls: { href: '/r/WinterWaterfalls', name: 'WinterWaterfalls', src: sampleAvatar(4) },
}

export const base = {
  ...slots,
  more: moreFor('abc123'),
  commentCount: '84',
  commentLabel: '84 comments',
  community: COMMUNITIES.PugLife,
  dateTime: '2026-12-15T12:00:00.000Z',
  href: '/r/PugLife/comments/abc123/our_pug_learned_to_open_the_back_door',
  postId: 'abc123',
  time: '3 hr. ago',
  title: 'Our pug learned to open the back door',
}

/**
 * The title and community that fit each kind of sample media, so a card never names one thing
 * over a picture of another. Text posts keep the pug's title and text.
 */
export const MEDIA = {
  gallery: {
    community: COMMUNITIES.Photography,
    title: 'Photos from our week away',
  },
  gif: {
    community: COMMUNITIES.Bumblebees,
    title: 'Bumblebee on the flowers, on a loop',
  },
  image: {
    community: COMMUNITIES.DogTraining,
    title: 'Our black puppy waits on the deck',
  },
  redgifs: {
    community: COMMUNITIES.ChristmasTrees,
    title: 'Decorating our pink Christmas tree',
  },
  video: {
    community: COMMUNITIES.Bumblebees,
    title: 'Bumblebee working the flowers',
  },
  waterfall: {
    community: COMMUNITIES.WinterWaterfalls,
    title: 'A frozen waterfall, on a loop',
  },
  youtube: {
    community: COMMUNITIES.ShortFilms,
    title: 'Big Buck Bunny, the whole short film',
  },
} as const

/** A card's own community and title for a kind of media. */
export function mediaProps(kind: keyof typeof MEDIA) {
  return { community: MEDIA[kind].community, title: MEDIA[kind].title }
}

/** The caption on the first picture of a card's gallery. */
export const GALLERY_CAPTION = 'The puppy on the deck, first morning.'

/**
 * The real player in a card's video slot, on a sample clip with its own poster. Inside a
 * closed cover it is `lazy`: no poster and `preload="none"`, so it requests nothing until
 * it is seen.
 */
export function CardPlayer({
  label,
  lazy = false,
  ratio,
}: {
  label: string
  lazy?: boolean
  ratio: RatioKey
}) {
  const { poster, src } = sampleVideo(ratio)
  return (
    <VideoPlayer
      captions={SAMPLE_CAPTIONS}
      initialMuted
      label={label}
      poster={lazy ? undefined : poster}
      preload={lazy ? 'none' : 'metadata'}
    >
      <source src={src} type="video/webm" />
    </VideoPlayer>
  )
}

export const PREVIEW =
  'He pressed the lever handle with his paw, leaned on the door, and walked out into the yard like he had done it all his life. We watched it twice on the camera. I want to keep him safe, so I would like to know what people use: a lock, a different handle, or a gate. He is nine kilos, very determined, and fully able to learn a new trick if the old one stops working. Neighbors say he has been seen at their fence too, looking pleased with himself. The first time, we blamed the wind. The second time, we blamed ourselves. By the third time he was waiting for us to watch before he did it, tail wagging, and that is when we installed the camera. The vet says pugs are stubborn and clever in equal parts, and that a bored pug is a busy pug, so we have also bought a puzzle feeder and a longer lead.'

export const LONG_TITLE =
  'After three seasons of failed attempts, a very long and detailed account of how I finally got my pug to stop opening the back door without losing a single sock, cushion, or the good blanket'

export const text = { kind: 'text', preview: PREVIEW } as const

/** True from 768px wide, where the card has square-to-round corners and larger type. */
export function isWide() {
  return matchMedia('(width >= 768px)').matches
}

/** Distance from the bottom of one box to the top of the next, in whole pixels. */
export function gap(above: Element, below: Element) {
  return Math.round(below.getBoundingClientRect().top - above.getBoundingClientRect().bottom)
}

/**
 * Records every click that lands in the story and stops links from leaving it, so a play
 * function can say what a click reached.
 */
export function recordClicks(canvasElement: HTMLElement) {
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

export const NSFW_IMAGE_HREF = '/r/DogTraining/comments/nsfw1/our_puppy_back_door'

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
export async function expectCardLook(canvasElement: HTMLElement, name: string) {
  // The mouse off the card, so no hover fill reaches the picture.
  await atRest(canvasElement)
  ;(document.activeElement as HTMLElement | null)?.blur()
  await pixelsReady(canvasElement)
  // A card below others is drawn on another pixel grid than a card alone on the page, which
  // shifts a picture's edge. The approved picture is the card alone, so the rest is hidden for
  // the shot, and only when a picture is really compared.
  const hidden: HTMLElement[] = []
  if (comparesLooks()) {
    const section = canvasElement.closest('section')
    const hide = (element: Element | null) => {
      if (element instanceof HTMLElement) {
        hidden.push(element)
        element.style.display = 'none'
      }
    }
    if (section) {
      for (
        let before = section.previousElementSibling;
        before;
        before = before.previousElementSibling
      ) {
        hide(before)
      }
      hide(section.querySelector(':scope > h2'))
    }
    window.scrollTo(0, 0)
  }
  try {
    await expectApprovedLook(canvasElement, name, { forcedStates: false })
  } finally {
    for (const element of hidden) element.style.display = ''
  }
}

/** The same file under a name no other story uses, so a request for it can only come from this story. */
export function bust(src: string, token: string) {
  return `${src}${src.includes('?') ? '&' : '?'}probe=${token}`
}

/** The files the page has requested since the story started, whose address matches. Vite's own module fetches don't count. */
export function requested(pattern: RegExp) {
  return performance
    .getEntriesByType('resource')
    .filter((entry) => entry.startTime >= since)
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
export async function expectNotRequested(pattern: RegExp) {
  const token = `control-${crypto.randomUUID()}`
  const control = new window.Image()
  control.src = bust(sampleThumbnail(1), token)
  await waitFor(() => expect(requested(new RegExp(`probe=${token}`))).toHaveLength(1), {
    timeout: 8000,
  })
  await expect(requested(pattern)).toEqual([])
}

/** What a pointer would hit at the centre of the picture, brought on screen first. */
export function hitOnPicture(picture: Element) {
  picture.scrollIntoView({ block: 'center' })
  const { height, left, top, width } = picture.getBoundingClientRect()
  return picture.ownerDocument.elementFromPoint(left + width / 2, top + height / 2)!
}

/** The element a pointer would hit at a point, brought on screen first. */
export function hitAt(card: Element, x: number, y: number) {
  card.scrollIntoView({ block: 'center' })
  const { left, top } = card.getBoundingClientRect()
  return card.ownerDocument.elementFromPoint(left + x, top + y)!
}

export const SPOILER_HREF = '/r/PugLife/comments/spoil1/our_pug_learned_to_open_the_back_door'

/** What a covered post must show before the button: the box closed, the name of the button, and a tap area. */
export async function expectCovered(canvasElement: HTMLElement, label: string) {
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
export async function expectRevealAndKeyboard(
  canvasElement: HTMLElement,
  userEvent: {
    click: (element: Element) => Promise<unknown>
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

type FlairArg = NonNullable<ComponentProps<typeof PostCard>['flair']>

export function textFlair(
  text: string,
  backgroundColor: string | null,
  textColor: FlairArg['textColor'],
): FlairArg {
  return { backgroundColor, parts: [{ kind: 'text', text }], textColor }
}

export const QUESTION = textFlair('Question', '#FFF07D', 'dark')

/**
 * Leaves the card as the owner sees it at rest: nothing focused, and the real mouse off the card,
 * so no focus ring or hover fill is left behind.
 */
export async function atRest(canvasElement: HTMLElement) {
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

const GALLERY_KEYS = ['3-4', '16-9', '1-1', '4-3'] as const

/** A gallery whose pictures all open `href`, as a card passes it; the first carries a caption. */
export function cardGallery(href: string, token?: string) {
  const items: GalleryItem[] = GALLERY_KEYS.map((key, index) => {
    const image = sampleImage(key)
    return {
      ...(index === 0 ? { caption: GALLERY_CAPTION } : {}),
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
    view: <Gallery items={items} label={MEDIA.gallery.title} />,
  }
}

/** The link on the picture of one slide, counted from 1. */
export function slideLink(canvas: ReturnType<typeof within>, slide: number) {
  return canvas.getByRole('group', { name: `${slide} of 4` }).querySelector('a')!
}

/** The gallery's own box inside a card: the element with the strip and the arrows. */
export function galleryBox(canvasElement: HTMLElement) {
  return canvasElement.querySelector('[aria-roledescription="slide"]')!.parentElement!
    .parentElement!
}

/**
 * An embed preview as a card passes it: Big Buck Bunny's own still for YouTube, a local file, or
 * the clip's poster for Redgifs, which is portrait (1080 by 1920).
 */
export function cardEmbed(provider: 'redgifs' | 'youtube') {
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
        label={MEDIA[provider].title}
        player={player.player}
      />
    ),
  }
}

/**
 * A GIF clip at a shape, as a card passes it. With `token` the clip and its still take probe
 * names, so a story can prove a cover requests neither. `covered` is for a card with a cover.
 */
export function cardGif(key: '16-9' | '9-16', token?: string, covered = false) {
  const video = sampleVideo(key)
  const alt = key === '16-9' ? 'A bumblebee on flowers' : 'A frozen waterfall'
  return {
    blurred: video.blurred,
    height: video.height,
    view: (
      <GifMedia
        alt={alt}
        clip={token ? bust(video.src, `${token}-clip`) : video.src}
        covered={covered}
        height={video.height}
        poster={token ? bust(video.poster, `${token}-poster`) : video.poster}
        width={video.width}
      />
    ),
    width: video.width,
  }
}

/** The card's box around the embed or the GIF: the element that holds the cover and the view. */
export function mediaHolder(canvasElement: HTMLElement, kind: 'embed' | 'gif') {
  return canvasElement.querySelector<HTMLElement>(`[class*="${kind}Box"]`)!
}

/** The preview's or the GIF's own box, which draws its radius and its border. */
export function ownBox(holder: HTMLElement) {
  return holder.querySelector<HTMLElement>('[class*="View"]')!.firstElementChild as HTMLElement
}

/** The height a box of this width and shape has: the shape's height between 220px and 540px. */
export function heightFor(width: number, ratio: number) {
  return Math.min(540, Math.max(220, width / ratio))
}

/** Proves the holder is its own box: not in the picture box, one border, and the same size as the box inside. */
export async function expectOwnBox(holder: HTMLElement) {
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
export async function expectRingInside(control: HTMLElement, holder: HTMLElement) {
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
export async function playEmbed(
  canvasElement: HTMLElement,
  userEvent: { click: (element: Element) => Promise<unknown> },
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

/**
 * Checks one picture or video card's box against its shape: the content width, the height the
 * shape asks for between 220px and 540px, 16px corners, and bars exactly where the shape differs
 * from the box's. A picture is never cropped and has its blurred copy; a video sits on black,
 * has no blurred copy and is the topmost thing in its box, above the card's link.
 */
export async function expectShape(root: HTMLElement, kind: 'image' | 'video', key: RatioKey) {
  const wide = isWide()
  const width = wide ? 588 : window.innerWidth - 32
  const ratio = ratioOf(key)
  const card = root.querySelector('article')!
  const media = card.querySelector('video') ?? card.querySelector('img:not([alt=""])')!
  const box = (
    card.querySelector('video')
      ? card.querySelector('[class*="videoBox"]')!
      : media.closest('a')!.parentElement!
  ) as HTMLElement
  const backdrop = card.querySelector('img[aria-hidden="true"]')
  const [phone, desktop] = BOX_HEIGHTS[key]
  const rect = box.getBoundingClientRect()
  await expect(Math.round(rect.width)).toBe(width)
  // A picture's tall and wide limits are exact: a rounded 540 and a rounded 220.
  if (kind === 'image' && (key === '1-3' || key === '4-1')) {
    await expect(Math.round(rect.height)).toBe(wide ? desktop : phone)
  } else {
    await expect(Math.abs(rect.height - (wide ? desktop : phone))).toBeLessThanOrEqual(1)
  }
  await expect(getComputedStyle(box).borderRadius).toBe('16px')
  await expect(getComputedStyle(media).objectFit).toBe('contain')
  if (kind === 'image') {
    // Nothing is cropped, and the blurred copy is there for every image.
    await expect(backdrop).not.toBeNull()
    await expect(getComputedStyle(backdrop!).objectFit).toBe('cover')
    // Bars show exactly when the box's shape differs from the photo's.
    const barred = WITH_BARS[wide ? 'desktop' : 'phone']
    const boxShape = rect.width / rect.height
    const photoShape = ratio.width / ratio.height
    await expect(Math.abs(boxShape - photoShape) > 0.02).toBe(barred.includes(key))
  } else {
    await expect(getComputedStyle(box).backgroundColor).toBe('rgb(0, 0, 0)')
    await expect(backdrop).toBeNull()
    // The player is the topmost thing in the box, above the card's link.
    media.scrollIntoView({ block: 'center' })
    const { left, top, width: w, height: h } = media.getBoundingClientRect()
    const hit = document.elementFromPoint(left + w / 2, top + h / 2)
    // The hit lands inside the player's own group, which fills the box.
    const player = box.querySelector<HTMLElement>('[role="group"]')!
    await expect(player.contains(hit)).toBe(true)
    await expect(Math.abs(player.getBoundingClientRect().width - rect.width)).toBeLessThanOrEqual(1)
    await expect(Math.abs(player.getBoundingClientRect().height - rect.height)).toBeLessThanOrEqual(
      1,
    )
  }
}

/** Shuts every cover a check opened, so the story rests on the covered post it is named for. */
export function closeCovers(root: HTMLElement) {
  for (const gate of root.querySelectorAll('details')) gate.open = false
}

const FEED_IMAGES = ['4-3', '3-2', '16-9'] as const

/** A feed's worth of cards for a story that needs a page behind a bar: pictures and text posts, in the feed's column. */
export function FeedCards({ count = 8 }: { count?: number }) {
  return (
    <div className={columns.column} style={{ display: 'grid', gap: 16, marginInline: 'auto' }}>
      {Array.from({ length: count }, (_, index) => {
        const postId = `feed${index}`
        const props = {
          ...base,
          more: moreFor(postId),
          postId,
          href: `/r/PugLife/comments/${postId}/our_pug_learned_to_open_the_back_door`,
        }
        return index % 3 === 1 ? (
          <PostCard key={postId} {...props} {...text} />
        ) : (
          <PostCard
            key={postId}
            {...props}
            {...mediaProps('image')}
            image={sampleImage(FEED_IMAGES[index % FEED_IMAGES.length]!)}
            kind="image"
          />
        )
      })}
    </div>
  )
}
