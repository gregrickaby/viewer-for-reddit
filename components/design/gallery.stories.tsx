import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Gallery, type GalleryItem } from '@/components/design/gallery'
import {
  boxOf,
  expectApprovedLook,
  expectTapArea,
  interact,
  pressKey,
  withMoves,
} from '@/components/design/story/play'
import { sampleImage, type RatioKey } from '@/components/design/story/sample-media'

const GAP = 8

/** A pill of dots, as a story reads it: its box, and the dots it draws. */
const PILL = '[class*="pill"]'

function Column({ children, width = 620 }: { children: ReactNode; width?: number }) {
  return <div style={{ maxWidth: '100%', width }}>{children}</div>
}

/**
 * Opens the gallery on a page, before the first paint, so a story named for that page never
 * shows the first one while it loads.
 */
function StartOn({ children, page }: { children: ReactNode; page: number }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const strip = box.current?.querySelector<HTMLElement>(
      '[aria-roledescription="slide"]',
    )?.parentElement
    strip?.scrollTo({ behavior: 'instant', left: page * (strip.clientWidth + GAP), top: 0 })
  }, [page])
  return <div ref={box}>{children}</div>
}

/** Pictures of the given shapes, each linking to its full size. */
function pictures(keys: readonly RatioKey[]): GalleryItem[] {
  return keys.map((key, index) => {
    const image = sampleImage(key)
    return {
      key: `${key}-${index}`,
      href: image.src,
      image: { alt: image.alt, height: image.height, src: image.src, width: image.width },
    }
  })
}

const NINE = ['3-4', '16-9', '1-1', '2-3', '3-2', '4-5', '9-16', '21-9', '4-3'] as const

const onOpen = fn()

const meta = preview.meta({
  title: 'Organisms/Gallery',
  component: Gallery,
  decorators: [
    (Story) => (
      <Column>
        <Story />
      </Column>
    ),
  ],
  args: {
    items: pictures(['3-4', '3-4']),
    label: 'Pictures from the trail',
    onOpen,
  },
})

function parts(canvasElement: HTMLElement) {
  const strip = canvasElement.querySelector<HTMLElement>(
    '[aria-roledescription="slide"]',
  )!.parentElement!
  const box = strip.parentElement!
  const slides = [...strip.querySelectorAll<HTMLElement>('[aria-roledescription="slide"]')]
  return { box, pill: box.querySelector<HTMLElement>(PILL), slides, strip }
}

function rect(element: Element) {
  const { bottom, height, left, right, top, width } = element.getBoundingClientRect()
  return { bottom, height, left, right, top, width }
}

/** The stop the strip rests on, in whole slides, whichever way the page reads. */
function pageOf(strip: HTMLElement) {
  return Math.round(Math.abs(strip.scrollLeft) / (strip.clientWidth + GAP))
}

/** Waits until the strip has come to rest exactly on a slide, and reports where. */
async function settledOn(strip: HTMLElement, page: number) {
  await waitFor(
    () =>
      expect(Math.abs(Math.abs(strip.scrollLeft) - page * (strip.clientWidth + GAP))).toBeLessThan(
        1.5,
      ),
    { timeout: 4000 },
  )
}

/**
 * The look the owner approved: nothing focused or hovered, every visible picture decoded, and no
 * animation running, so the screenshot never catches a half-moved dot or a half-loaded picture.
 */
async function expectGalleryLook(canvasElement: HTMLElement, name: string) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  const pictures = [...canvasElement.querySelectorAll('img')].filter((img) => img.checkVisibility())
  await waitFor(() =>
    expect(pictures.every((img) => img.complete && img.naturalWidth > 0)).toBe(true),
  )
  await Promise.all(pictures.map((img) => img.decode()))
  await Promise.all(document.getAnimations().map((animation) => animation.finished))
  await moveMouseAway()
  await new Promise((resolve) => setTimeout(resolve, 500))
  await nextFrames()
  await expectApprovedLook(canvasElement, name, { forcedStates: false })
}

/** Puts the real mouse in a corner away from the gallery, so no hover look is left on it. */
async function moveMouseAway() {
  if (!('__vitest_browser__' in globalThis) || !matchMedia('(hover: hover)').matches) return
  const { userEvent } = await import('vitest/browser')
  await userEvent.hover(document.documentElement, {
    position: { x: window.innerWidth - 4, y: window.innerHeight - 4 },
  })
}

async function nextFrames(count = 2) {
  for (let left = 0; left < count; left++) {
    await new Promise((resolve) => requestAnimationFrame(resolve))
  }
}

/** Arrows, dots and slides must all say the same page. */
async function expectPage(
  canvasElement: HTMLElement,
  page: number,
  count: number,
  initial = false,
) {
  const { box, pill, slides, strip } = parts(canvasElement)
  await settledOn(strip, page)
  await waitFor(() => {
    expect(
      box.querySelector('button[aria-label="Previous page"]')!.getAttribute('aria-disabled'),
    ).toBe(String(page === 0))
    expect(box.querySelector('button[aria-label="Next page"]')!.getAttribute('aria-disabled')).toBe(
      String(page === count - 1),
    )
    expect(pill!.style.getPropertyValue('--page')).toBe(String(page))
    expect(slides.map((slide) => slide.hasAttribute('inert'))).toEqual(
      slides.map((_, index) => index !== page),
    )
  })
  await waitFor(() =>
    expect(canvasElement.querySelector('[role="status"]')!.textContent).toBe(
      initial ? '' : `Item ${page + 1} of ${count}`,
    ),
  )
}

async function click(element: Element) {
  await (element as HTMLElement).click()
}

/** A real arrow key press where the browser can send one, a dispatched one in the Storybook UI. */
async function press(key: 'ArrowLeft' | 'ArrowRight', target: HTMLElement) {
  if (await pressKey(key)) return
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }))
}

/**
 * Two pictures, the smallest gallery: the first one, the left arrow dimmed at the start, and a
 * pill of two dots. The box is 540px high (or the screen's width when that is less), 16px
 * round, with an edge line. Each picture sits over its own blurred copy on a 20% black slide,
 * and the slides are 8px apart. The arrows are 32px circles, 12px in and centered, in 60%
 * black. The pill sits 21px above the bottom.
 *
 * @summary two pictures, at the first
 */
export const TwoPictures = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const { box, pill, slides, strip } = parts(canvasElement)
    const group = canvas.getByRole('group', { name: 'Pictures from the trail' })
    await expect(group).toHaveAttribute('aria-roledescription', 'carousel')
    await expect(slides.map((slide) => slide.getAttribute('aria-label'))).toEqual([
      '1 of 2',
      '2 of 2',
    ])

    const frame = rect(box)
    await expect(Math.round(frame.height)).toBe(Math.min(540, window.innerWidth))
    await expect(getComputedStyle(box).borderRadius).toBe('16px')
    await expect(getComputedStyle(box, '::after').boxShadow).toContain('inset')
    await expect(Math.round(rect(slides[1]!).left - rect(slides[0]!).right)).toBe(GAP)
    await expect(getComputedStyle(slides[0]!).backgroundColor).toBe('rgba(0, 0, 0, 0.2)')
    await expect(getComputedStyle(slides[0]!).scrollSnapStop).toBe('always')

    const style = getComputedStyle(strip)
    await expect(style.scrollSnapType).toBe('x mandatory')
    await expect(style.overscrollBehaviorX).toBe('contain')
    await expect(strip.offsetHeight).toBe(strip.clientHeight)

    const picture = slides[0]!.querySelector<HTMLImageElement>('a img[alt]:not([alt=""])')!
    await expect(getComputedStyle(picture).objectFit).toBe('contain')
    const backdrop = slides[0]!.querySelector<HTMLImageElement>('img[alt=""]')!
    const blur = getComputedStyle(backdrop)
    await expect(blur.objectFit).toBe('cover')
    await expect(blur.opacity).toBe('0.3')
    await expect(blur.filter).toBe('blur(24px)')
    await expect(blur.transform).not.toBe('none')

    const previous = canvas.getByRole('button', { name: 'Previous page' })
    const next = canvas.getByRole('button', { name: 'Next page' })
    for (const arrow of [previous, next]) {
      await expect(boxOf(arrow)).toEqual({ width: 32, height: 32 })
      await expect(boxOf(arrow.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
      await expect(getComputedStyle(arrow).backgroundColor).toBe('rgba(0, 0, 0, 0.6)')
      await expect(Math.round(rect(arrow).top + 16 - (frame.top + frame.height / 2))).toBe(0)
    }
    await expect(Math.round(rect(previous).left - frame.left)).toBe(12)
    await expect(Math.round(frame.right - rect(next).right)).toBe(12)
    await expect(getComputedStyle(next).color).toBe('rgb(255, 255, 255)')
    await expect(previous).toHaveAttribute('aria-disabled', 'true')
    await expect(getComputedStyle(previous).color).not.toBe('rgb(255, 255, 255)')
    await expectTapArea(previous)
    await expectTapArea(next)

    await expect(boxOf(pill!)).toEqual({ width: 28, height: 16 })
    await expect(Math.round(frame.bottom - rect(pill!).bottom)).toBe(21)
    await expect(getComputedStyle(pill!).backgroundColor).toBe('rgba(0, 0, 0, 0.6)')
    await expect(getComputedStyle(pill!).borderRadius).toBe('8px')
    await expect(pill).toHaveAttribute('aria-hidden', 'true')
    await expect(pill!.querySelector('button')).toBeNull()
    await expect(canvasElement.querySelector('[role="status"]')!.textContent).toBe('')
    await expect(pill!.querySelector('[data-parity]')).toBeNull()

    // A click on the dimmed arrow neither moves the strip nor reaches the picture's link.
    await interact(async () => {
      onOpen.mockClear()
      await click(previous)
      await nextFrames()
      await expect(strip.scrollLeft).toBe(0)
      await expect(onOpen).not.toHaveBeenCalled()
      await click(next)
      await expectPage(canvasElement, 1, 2)
      await click(next)
      await nextFrames()
      await expectPage(canvasElement, 1, 2)
    })
  },
})

/** The page turns run here, out of the sidebar, so the story above never leaves the first picture it is named for. */
export const TwoPicturesTurn = TwoPictures.extend({
  name: 'Two pictures turn',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await TwoPictures.input.play?.(context)
  }),
})

/**
 * A gallery of nine at the first picture. The pill shows four dots, the far one half size, and
 * the arrow at the start is dimmed.
 *
 * @summary nine pictures, at the first
 */
export const FirstPage = meta.story({
  args: { items: pictures(NINE) },
  play: async ({ canvasElement }) => {
    const { pill } = parts(canvasElement)
    await expectPage(canvasElement, 0, 9, true)
    await expect(boxOf(pill!)).toEqual({ width: 52, height: 16 })
    const dots = [...pill!.querySelectorAll<HTMLElement>('[class*="dot"]')].filter(
      (dot) => !dot.className.includes('dotWindow') && !dot.className.includes('dots'),
    )
    await expect(dots).toHaveLength(9)
    await expect(dots.map((dot) => dot.className.includes('edge'))).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
      false,
      false,
      false,
    ])
  },
})

/**
 * Waits for the pill's dots to stop moving. It grows and shrinks as the page changes, which a
 * busy machine can stretch past what `waitFor` allows.
 */
async function dotsAtRest(pill: Element) {
  await Promise.allSettled(
    pill.getAnimations({ subtree: true }).map((animation) => animation.finished),
  )
}

/** The pill of the fourth of nine, as both stories that reach it see it. */
async function expectFourthOfNine(canvasElement: HTMLElement) {
  const { pill, strip } = parts(canvasElement)
  await dotsAtRest(pill!)
  await waitFor(() => expect(boxOf(pill!)).toEqual({ width: 88, height: 16 }))
  await expect(pageOf(strip)).toBe(3)
  const dot = pill!.querySelector<HTMLElement>(
    '[class*="dot"]:not([class*="dots"]):not([class*="Window"])',
  )!
  await expect(getComputedStyle(dot).width).toBe('6px')
  const dots = [...pill!.querySelectorAll<HTMLElement>('[class*="edge"]')]
  await expect(dots).toHaveLength(2)
  const current = pill!.querySelector<HTMLElement>('[class*="current"]')!
  await waitFor(() => expect(Math.round(rect(current).left - rect(pill!).left)).toBe(2 + 3 + 36))
  await expect(getComputedStyle(current).backgroundColor).toBe('rgb(255, 255, 255)')
}

/**
 * The fourth of nine, reached with the arrow. The pill is seven dots wide (88px) with the
 * current one in the fourth place and the dots at both ends half size. The dots slide so the
 * current one stays put.
 *
 * @summary nine pictures, at the fourth
 */
export const MiddleOfMany = meta.story({
  args: { items: pictures(NINE) },
  decorators: [
    (Story) => (
      <StartOn page={3}>
        <Story />
      </StartOn>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expectPage(canvasElement, 3, 9, true)
    await expectFourthOfNine(canvasElement)
  },
})

/**
 * The last of nine: the pill is four dots again, and the arrow at the end is dimmed. A click
 * on it goes nowhere: the gallery doesn't wrap.
 *
 * @summary nine pictures, at the last
 */
export const LastPage = meta.story({
  args: { items: pictures(NINE) },
  decorators: [
    (Story) => (
      <StartOn page={8}>
        <Story />
      </StartOn>
    ),
  ],
  play: async ({ canvasElement }) => {
    const { pill } = parts(canvasElement)
    await expectPage(canvasElement, 8, 9, true)
    await dotsAtRest(pill!)
    await waitFor(() => expect(boxOf(pill!)).toEqual({ width: 52, height: 16 }))
  },
})

/**
 * Pictures of five shapes in one box: tall, wide, square, 1:3 and 4:1. The box never changes
 * height, and each picture fits inside it with the blurred copy filling the bars.
 *
 * @summary a tall, a wide, a square and two extreme shapes
 */
export const MixedShapes = meta.story({
  args: { items: pictures(['9-16', '21-9', '1-1', '1-3', '4-1']) },
  play: async ({ canvas, canvasElement }) => {
    const { box, slides, strip } = parts(canvasElement)
    const height = Math.round(rect(box).height)
    const next = canvas.getByRole('button', { name: 'Next page' })
    await interact(async () => {
      for (let page = 0; page < 5; page++) {
        if (page > 0) await click(next)
        await expectPage(canvasElement, page, 5, page === 0)
        await expect(Math.round(rect(box).height)).toBe(height)
        const picture = slides[page]!.querySelector<HTMLImageElement>('a img')!
        await waitFor(() => expect(picture.complete).toBe(true))
        const fit = rect(picture)
        await expect(fit.height).toBeLessThanOrEqual(height + 1)
        await expect(fit.width).toBeLessThanOrEqual(rect(strip).width + 1)
      }
    })
  },
})

/** The moves of the story above run here, out of the sidebar, so it never leaves the state it is named for. */
export const MixedShapesTurn = MixedShapes.extend({
  name: 'Mixed shapes turn',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await MixedShapes.input.play?.(context)
  }),
})

const LONG =
  'He pressed the lever handle with his paw, leaned on the door, and walked out into the yard like he had done it all his life. We watched it twice on the camera, then once more in slow motion. I want to keep him safe, so I would like to know what people use: a lock, a different handle, or a gate. He is nine kilos, very determined, and fully able to learn a new trick if the old one stops working.'

/**
 * Four captions: a short one, a long one, a link alone, and both. Text is white 12px on 60% black
 * over the picture, two lines at most, with "more" only where the text is cut. A link has the
 * text on one line, and opens in a new tab with `noopener nofollow ugc`. The caption sits above the
 * dots and clear of the arrows.
 *
 * @summary short, long, link only and both
 */
export const Captions = meta.story({
  args: {
    items: pictures(['3-2', '3-2', '3-2', '3-2']).map((item, index) => ({
      ...item,
      ...[
        { caption: 'A quiet morning on the ridge' },
        { caption: LONG },
        {
          link: {
            href: 'https://example.com/trail-guide/ridge',
            label: 'example.com/trail-guide/ridge',
          },
        },
        {
          caption: LONG,
          link: {
            href: 'https://example.com/trail-guide/ridge',
            label: 'example.com/trail-guide/ridge',
          },
        },
      ][index],
    })),
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { box, pill, slides, strip } = parts(canvasElement)
    const next = canvas.getByRole('button', { name: 'Next page' })
    const text = (slide: HTMLElement) => slide.querySelector<HTMLElement>('p[title]')

    await expect(text(slides[0]!)!.textContent).toBe('A quiet morning on the ridge')
    await expect(slides[0]!.querySelector('[class*="more"]')).toBeNull()
    const style = getComputedStyle(text(slides[0]!)!)
    await expect(style.fontSize).toBe('12px')
    await expect(style.color).toBe('rgb(255, 255, 255)')
    // The caption is above the pill, and below nothing but the picture.
    await expect(rect(slides[0]!.querySelector('div[data-expanded]')!).bottom).toBeLessThan(
      rect(pill!).top,
    )

    await interact(async () => {
      await click(next)
      await expectPage(canvasElement, 1, 4)
      const more = await waitFor(() => {
        const button = slides[1]!.querySelector<HTMLButtonElement>('button[class*="more"]')
        if (!button) throw new Error('no more button yet')
        return button
      })
      await expect(more).toHaveTextContent('more')
      await expect(more).toHaveAttribute('aria-expanded', 'false')
      await expectGalleryLook(canvasElement, 'gallery-caption-long')
      const clamped = text(slides[1]!)!
      await expect(clamped.scrollHeight).toBeGreaterThan(clamped.clientHeight)
      await expect(Math.round(clamped.clientHeight)).toBe(32)
      // The tap area is 44px square: 24px up over the text, 4px down, 8px each side.
      const { bottom, left, right, top } = rect(more)
      await expect(Math.round(right - left) + 16).toBeGreaterThanOrEqual(44)
      await expect(Math.round(bottom - top) + 28).toBe(44)
      for (const [x, y] of [
        [left - 7, top - 23],
        [right + 7, top - 23],
        [left - 7, bottom + 3],
        // The caption's rounded corner clips the last few pixels.
        [right + 3, bottom + 3],
      ] as const) {
        await expect(document.elementFromPoint(x, y)).toBe(more)
      }
      await userEvent.click(more)
      await expect(more).toHaveTextContent('less')
      await expect(more).toHaveAttribute('aria-expanded', 'true')
      // Open, the text shows in full, or scrolls under the caption's cap and is a stop in the tab order.
      await expect(clamped.getAttribute('tabindex') === '0').toBe(
        clamped.scrollHeight > clamped.clientHeight + 1,
      )
      // The open caption stops short of the arrows' tap area.
      const arrow = canvas.getByRole('button', { name: 'Next page' })
      await expect(
        rect(slides[1]!.querySelector('div[data-expanded]')!).top,
      ).toBeGreaterThanOrEqual(rect(arrow).bottom + 6 - 1)
      await userEvent.click(more)
      await expect(more).toHaveTextContent('more')

      await click(next)
      await expectPage(canvasElement, 2, 4)
      const link = slides[2]!.querySelector<HTMLAnchorElement>('a[target="_blank"]')!
      await expect(link).toHaveAttribute('rel', 'noopener nofollow ugc')
      await expect(link.textContent).toBe('example.com/trail-guide/ridge')
      await expect(boxOf(link).height).toBeLessThanOrEqual(16)
      await expect(getComputedStyle(link).fontWeight).toBe('700')
      await expect(slides[2]!.querySelector('p[title]')).toBeNull()

      await click(next)
      await expectPage(canvasElement, 3, 4)
      await expect(Math.round(text(slides[3]!)!.clientHeight)).toBe(16)
      await expect(slides[3]!.querySelector('a[target="_blank"]')).not.toBeNull()
      await waitFor(() => expect(slides[3]!.querySelector('button[class*="more"]')).not.toBeNull())
      // Beside the link the caption's text is one line, so the tap area is 44px tall: 24px up, 4 down.
      const beside = slides[3]!.querySelector<HTMLElement>('button[class*="more"]')!
      const edge = rect(beside)
      await expect(Math.round(edge.height) + 28).toBe(44)
      for (const y of [edge.top - 23, edge.bottom + 3]) {
        await expect(document.elementFromPoint(edge.left + edge.width / 2, y)).toBe(beside)
      }
      const bothLink = slides[3]!.querySelector<HTMLElement>('a[target="_blank"]')!
      await expect(rect(bothLink).right).toBeLessThanOrEqual(edge.left - 8)

      // Open, the text scrolls under the cap and the row with the link and "less" stays whole,
      // with the caption's 4px of padding under it.
      await userEvent.click(beside)
      await expect(beside).toHaveTextContent('less')
      const open = slides[3]!.querySelector<HTMLElement>('div[data-expanded]')!
      const openText = text(slides[3]!)!
      const row = beside.parentElement!
      const expectRowWhole = async () => {
        await expect(rect(open).bottom - rect(row).bottom).toBeGreaterThanOrEqual(3.5)
        await expect(rect(row).top).toBeGreaterThanOrEqual(rect(openText).bottom - 0.5)
        await expect(rect(row).height).toBeGreaterThanOrEqual(15.5)
        await expect(rect(bothLink).bottom).toBeLessThanOrEqual(rect(open).bottom - 4 + 0.5)
      }
      await expectRowWhole()
      openText.scrollTop = openText.scrollHeight
      await nextFrames()
      await expectRowWhole()
      if (openText.scrollHeight > openText.clientHeight + 1) {
        // The scrolling text is a named stop in the tab order, only while it overflows.
        await expect(openText).toHaveAttribute('tabindex', '0')
        await expect(openText).toHaveAttribute('aria-label', 'Caption text')
      }
      openText.scrollTop = 0
      await expectGalleryLook(canvasElement, 'gallery-caption-open-link')
      await expect(rect(box).height).toBeGreaterThan(0)
      await expect(strip.scrollLeft).not.toBe(0)
    })
  },
})

/** The moves of the story above run here, out of the sidebar, so it never leaves the state it is named for. */
export const CaptionsOpen = Captions.extend({
  name: 'Captions open',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await Captions.input.play?.(context)
  }),
})

/**
 * A gallery of one: the picture alone, with no arrows and no dots.
 *
 * @summary one picture
 */
export const OnePicture = meta.story({
  args: { items: pictures(['4-5']) },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryAllByRole('button')).toHaveLength(0)
    const { pill, strip } = parts(canvasElement)
    await expect(pill).toBeNull()
    await expect(strip.hasAttribute('tabindex')).toBe(false)
    const group = canvas.getByRole('group', { name: 'Pictures from the trail' })
    await expect(group.hasAttribute('aria-roledescription')).toBe(false)
    await expect(canvasElement.querySelector('[aria-roledescription="slide"]')).toHaveAttribute(
      'aria-label',
      '1 of 1',
    )
  },
})

/**
 * The gallery in a 320px column. It keeps its shape rules: the arrows stay 12px in, the pill 21px up.
 *
 * @summary a narrow card
 */
export const NarrowCard = meta.story({
  decorators: [
    (Story) => (
      <Column width={320}>
        <Story />
      </Column>
    ),
  ],
  args: { items: pictures(['9-16', '16-9', '1-1']) },
  play: async ({ canvas, canvasElement }) => {
    const { box, pill } = parts(canvasElement)
    await expect(Math.round(rect(box).width)).toBe(Math.min(320, rect(box.parentElement!).width))
    const next = canvas.getByRole('button', { name: 'Next page' })
    await expect(Math.round(rect(box).right - rect(next).right)).toBe(12)
    await expect(Math.round(rect(box).bottom - rect(pill!).bottom)).toBe(21)
    await expectTapArea(next)
    await interact(async () => {
      await click(next)
      await expectPage(canvasElement, 1, 3)
    })
  },
})

/** The moves of the story above run here, out of the sidebar, so it never leaves the state it is named for. */
export const NarrowCardTurns = NarrowCard.extend({
  name: 'Narrow card turns',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await NarrowCard.input.play?.(context)
  }),
})

/**
 * A picture that can't load: no broken-image icon, only the dark box with the alt text, which is
 * readable.
 *
 * @summary a picture that fails to load
 */
export const BrokenPicture = meta.story({
  args: {
    items: [
      {
        key: 'broken',
        href: '/missing/picture.jpg',
        image: {
          alt: 'A heron standing in the shallows at dawn',
          height: 3,
          src: '/missing/picture.jpg',
          width: 4,
        },
      },
      ...pictures(['4-3']),
    ],
  },
  play: async ({ canvas, canvasElement }) => {
    const { slides } = parts(canvasElement)
    const alt = await canvas.findByText('A heron standing in the shallows at dawn')
    await expect(alt).toBeVisible()
    await expect(slides[0]!.querySelector('img:not([alt=""])')).toBeNull()
    await expect(getComputedStyle(slides[0]!).backgroundColor).toBe('rgb(0, 0, 0)')
    await expect(getComputedStyle(alt).color).toBe('rgb(255, 255, 255)')
  },
})

/**
 * The keyboard: Right and Left on the strip move one picture and stop at the ends. Only the
 * picture in view is in the tab order.
 *
 * @summary arrow keys on the strip
 */
export const Keyboard = meta.story({
  args: { items: pictures(['3-4', '16-9', '1-1']) },
  play: async ({ canvas, canvasElement }) => {
    const { slides, strip } = parts(canvasElement)
    await interact(async () => {
      strip.focus()
      await expect(strip).toHaveFocus()
      await press('ArrowLeft', strip)
      await nextFrames(4)
      await expect(pageOf(strip)).toBe(0)

      await press('ArrowRight', strip)
      await expectPage(canvasElement, 1, 3)
      await press('ArrowRight', strip)
      await expectPage(canvasElement, 2, 3)
      await press('ArrowRight', strip)
      await nextFrames(4)
      await expectPage(canvasElement, 2, 3)
      await press('ArrowLeft', strip)
      await expectPage(canvasElement, 1, 3)

      // Pictures out of view can't be reached or read by a screen reader.
      await expect(slides[1]!.hasAttribute('inert')).toBe(false)
      await expect(slides[0]!.hasAttribute('inert')).toBe(true)
      await expect(
        canvas.getAllByRole('link').filter((link) => !link.closest('[inert]')),
      ).toHaveLength(1)

      // From a link inside the picture, the keys work too, and focus stays on the gallery.
      const link = canvas.getAllByRole('link').find((candidate) => !candidate.closest('[inert]'))!
      link.focus({ focusVisible: true } as FocusOptions)
      // The slide clips its content, so the keyboard ring sits inside the picture.
      await expect(getComputedStyle(link).outlineStyle).toBe('solid')
      await expect(getComputedStyle(link).outlineOffset).toBe('-2px')
      await press('ArrowRight', link)
      await expectPage(canvasElement, 2, 3)
      await expect(strip).toHaveFocus()
    })
  },
})

/** The moves of the story above run here, out of the sidebar, so it never leaves the state it is named for. */
export const KeyboardMoves = Keyboard.extend({
  name: 'Keyboard moves',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await Keyboard.input.play?.(context)
  }),
})

/**
 * A swipe and the arrows, one after the other. The swipe is a real scroll of the strip; the
 * arrows, the dots and the keys follow where it landed. Two quick clicks go two pictures.
 *
 * @summary a swipe, then arrows
 */
export const SwipeAndArrows = meta.story({
  args: { items: pictures(NINE) },
  play: async ({ canvas, canvasElement }) => {
    const { strip } = parts(canvasElement)
    const pitch = strip.clientWidth + GAP
    await interact(async () => {
      strip.scrollTo({ left: 2 * pitch, behavior: 'instant' })
      await expectPage(canvasElement, 2, 9)

      const next = canvas.getByRole('button', { name: 'Next page' })
      await click(next)
      await click(next)
      await expectPage(canvasElement, 4, 9)

      strip.scrollTo({ left: 1 * pitch, behavior: 'instant' })
      await expectPage(canvasElement, 1, 9)
      await click(canvas.getByRole('button', { name: 'Previous page' }))
      await expectPage(canvasElement, 0, 9)
      await expect(canvas.getByRole('button', { name: 'Previous page' })).toHaveAttribute(
        'aria-disabled',
        'true',
      )
    })
  },
})

/** The moves of the story above run here, out of the sidebar, so it never leaves the state it is named for. */
export const SwipeAndArrowsMoves = SwipeAndArrows.extend({
  name: 'Swipe and arrows move',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await SwipeAndArrows.input.play?.(context)
  }),
})

/**
 * Right to left: the first picture is at the right, the "Previous" arrow too, its caret turned
 * to point at the start. The Right key goes back, and the strip scrolls to negative offsets.
 *
 * @summary a right-to-left page
 */
export const RightToLeft = meta.story({
  decorators: [
    (Story) => (
      <div dir="rtl">
        <Story />
      </div>
    ),
  ],
  args: { items: pictures(['3-4', '16-9', '1-1']) },
  play: async ({ canvas, canvasElement }) => {
    const { box, slides, strip } = parts(canvasElement)
    const previous = canvas.getByRole('button', { name: 'Previous page' })
    const next = canvas.getByRole('button', { name: 'Next page' })
    await expect(rect(previous).left).toBeGreaterThan(rect(next).left)
    await expect(Math.round(rect(box).right - rect(previous).right)).toBe(12)
    await expect(rect(slides[0]!).left).toBeGreaterThan(rect(slides[1]!).left)
    await expect(previous).toHaveAttribute('aria-disabled', 'true')

    await interact(async () => {
      await click(next)
      await expectPage(canvasElement, 1, 3)
      await expect(strip.scrollLeft).toBeLessThan(0)

      strip.focus()
      await press('ArrowLeft', strip)
      await expectPage(canvasElement, 2, 3)
      await press('ArrowRight', strip)
      await expectPage(canvasElement, 1, 3)
    })
  },
})

/** The moves of the story above run here, out of the sidebar, so it never leaves the state it is named for. */
export const RightToLeftTurns = RightToLeft.extend({
  name: 'Right to left turns',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await RightToLeft.input.play?.(context)
  }),
})

/** The arrow presses that reach these pages run here, out of the sidebar, so the stories above open on their page and never move. */
export const MiddleOfManyReached = meta.story({
  name: 'Fourth of nine, reached with the arrow',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { items: pictures(NINE) },
  play: async ({ canvas, canvasElement }) => {
    const next = canvas.getByRole('button', { name: 'Next page' })
    for (const page of [1, 2, 3]) {
      await click(next)
      await expectPage(canvasElement, page, 9)
    }
    await expectFourthOfNine(canvasElement)
    await expectGalleryLook(canvasElement, 'gallery-middle-of-many')
  },
})

export const LastPageReached = meta.story({
  name: 'Last of nine, reached with the arrow',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { items: pictures(NINE) },
  play: async ({ canvas, canvasElement }) => {
    const { pill, strip } = parts(canvasElement)
    const next = canvas.getByRole('button', { name: 'Next page' })
    for (let page = 1; page <= 8; page++) {
      await click(next)
      await waitFor(() => expect(pageOf(strip)).toBe(page), { timeout: 4000 })
    }
    await expectPage(canvasElement, 8, 9)
    await dotsAtRest(pill!)
    await waitFor(() => expect(boxOf(pill!)).toEqual({ width: 52, height: 16 }))
    await click(next)
    await nextFrames(4)
    await expectPage(canvasElement, 8, 9)
  },
})
