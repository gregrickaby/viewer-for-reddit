import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PictureDialog, type PictureDialogItem } from '@/components/design/picture-dialog'
import { byTheme, interact, pressKey, withMoves } from '@/components/design/story/play'
import { sampleImage, type RatioKey } from '@/components/design/story/sample-media'

const onClose = fn()

/** A 200 by 150 picture, smaller than any screen, drawn from a data URL so it needs no network. */
const SMALL_SRC =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150" viewBox="0 0 200 150"><rect width="200" height="150" fill="#8ba2ad"/><circle cx="100" cy="75" r="40" fill="#eef1f3"/></svg>',
  )

/** A picture of the given shape, with a link to its own file. */
function picture(key: RatioKey, extra: Partial<PictureDialogItem> = {}): PictureDialogItem {
  const image = sampleImage(key)
  return {
    key,
    image: { alt: image.alt, height: image.height, src: image.src, width: image.width },
    original: image.src,
    ...extra,
  }
}

const GALLERY = ['3-4', '16-9', '1-1'] as const

function gallery(): PictureDialogItem[] {
  return GALLERY.map((key) => picture(key))
}

const meta = preview.meta({
  title: 'Organisms/Picture dialog',
  component: PictureDialog,
  parameters: { layout: 'fullscreen' },
  args: {
    items: [picture('16-9')],
    label: 'Picture from the trail',
    onClose,
    open: true,
  },
})

/** Waits out the dialog's grow, so sizes and opacity are read at rest. */
async function settled() {
  await Promise.all(document.getAnimations().map((animation) => animation.finished))
}

function dialogOf(canvasElement: HTMLElement) {
  return canvasElement.querySelector('dialog')!
}

function rect(element: Element) {
  const { bottom, height, left, right, top, width } = element.getBoundingClientRect()
  return { bottom, height, left, right, top, width }
}

function overlap(a: Element, b: Element) {
  const one = rect(a)
  const two = rect(b)
  return (
    one.left < two.right && two.left < one.right && one.top < two.bottom && two.top < one.bottom
  )
}

/** Waits for the picture to decode, then checks it is whole, in shape and no larger than itself. */
async function expectWhole(picture: HTMLElement, dialog: HTMLElement) {
  const image = picture as HTMLImageElement
  await waitFor(() => expect(image.complete && image.naturalWidth > 0).toBe(true))
  const screen = rect(dialog)
  const scale = Math.min(1, screen.width / image.naturalWidth, screen.height / image.naturalHeight)
  const shown = rect(image)
  await expect(Math.abs(shown.width - image.naturalWidth * scale)).toBeLessThan(2)
  await expect(Math.abs(shown.height - image.naturalHeight * scale)).toBeLessThan(2)
  await expect(shown.left).toBeGreaterThanOrEqual(screen.left - 1)
  await expect(shown.right).toBeLessThanOrEqual(screen.right + 1)
  await expect(shown.top).toBeGreaterThanOrEqual(screen.top - 1)
  await expect(shown.bottom).toBeLessThanOrEqual(screen.bottom + 1)
}

/** The panel is the whole screen, square, in the theme's solid color, and the close button sits in its corner. */
async function expectPanel(canvasElement: HTMLElement, closeButton: HTMLElement) {
  const dialog = dialogOf(canvasElement)
  await expect(dialog.open).toBe(true)
  await expect(dialog.matches(':modal')).toBe(true)
  await expect(dialog).not.toHaveAttribute('role')
  await expect(dialog).not.toHaveAttribute('aria-modal')
  const screen = rect(dialog)
  await expect(Math.round(screen.width)).toBe(window.innerWidth)
  await expect(Math.round(screen.height)).toBe(window.innerHeight)
  const style = getComputedStyle(dialog)
  await expect(style.borderRadius).toBe('0px')
  await expect(style.borderTopWidth).toBe('0px')
  await expect(style.paddingTop).toBe('0px')
  await expect(style.backgroundColor).toBe(byTheme('rgb(255, 255, 255)', 'rgb(24, 28, 31)'))
  await expect(style.overscrollBehaviorY).toBe('contain')
  await expect(getComputedStyle(dialog, '::backdrop').overscrollBehaviorY).toBe('contain')
  await expect(getComputedStyle(dialog, '::backdrop').overflow).toBe('hidden')
  await expect(getComputedStyle(document.documentElement).overflow).not.toBe('hidden')
  await expect(getComputedStyle(document.body).overflow).not.toBe('hidden')

  const close = rect(closeButton)
  await expect(Math.round(close.width)).toBe(48)
  await expect(Math.round(close.height)).toBe(48)
  await expect(Math.round(close.top - screen.top)).toBe(12)
  await expect(Math.round(screen.right - close.right)).toBe(12)
  const button = getComputedStyle(closeButton)
  await expect(button.backgroundColor).toBe('rgba(0, 0, 0, 0.6)')
  await expect(button.color).toBe('rgb(255, 255, 255)')
  await expect(button.borderRadius).not.toBe('0px')
  await expect(button.touchAction).not.toBe('none')
  await expect(style.touchAction).not.toBe('none')
}

/** The slide in view, as the gallery numbers it: "2 of 3". */
function inView(canvasElement: HTMLElement) {
  return canvasElement
    .querySelector('[aria-roledescription="slide"]:not([inert])')
    ?.getAttribute('aria-label')
}

/** A real key press where the browser can send one, a dispatched one in the Storybook UI. */
async function press(key: string, target: HTMLElement) {
  if (await pressKey(key)) return
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }))
}

/**
 * One wide picture, full screen. The panel is the whole screen with square corners and no border,
 * white in light and the hover surface in dark. The picture is drawn whole, centered, never
 * past its own size. The close button is a 48px pill, 12px from the top and end edges, over
 * 60% black with a white 20px cross. "Open original" is a 32px pill in the opposite top corner, centered on the close button. With no caption there is no bar at the bottom.
 *
 * @summary one wide picture
 */
export const WidePicture = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await settled()
    const picture = await canvas.findByRole('img', { name: sampleImage('16-9').alt })
    await expectWhole(picture, dialogOf(canvasElement))
    const close = canvas.getByRole('button', { name: 'Close lightbox' })
    await expectPanel(canvasElement, close)
    const original = canvas.getByRole('link', { name: 'Open original' })
    await expect(original).toHaveAttribute('href', sampleImage('16-9').src)
    await expect(original).toHaveAttribute('target', '_blank')
    await expect(original).toHaveAttribute('rel', 'noopener nofollow ugc')
    await expect(overlap(original, close)).toBe(false)
    const screen = rect(dialogOf(canvasElement))
    const link = rect(original)
    await expect(Math.round(link.left - screen.left)).toBe(12)
    await expect(Math.round(link.top + link.height / 2)).toBe(
      Math.round(rect(close).top + rect(close).height / 2),
    )
    await expect(getComputedStyle(original).backgroundColor).toBe('rgba(0, 0, 0, 0.6)')
    await expect(getComputedStyle(original).color).toBe('rgb(255, 255, 255)')
    await expect(close).toHaveFocus()
    await expect(canvasElement.querySelector('[class*="caption"]')).toBeNull()
    await expect(canvas.queryByRole('button', { name: /page/i })).toBeNull()
    // WebKit on Linux has no `dynamic-range-limit`, so there is nothing to read there.
    if (CSS.supports('dynamic-range-limit', 'no-limit')) {
      await expect(getComputedStyle(dialogOf(canvasElement)).dynamicRangeLimit).toBe('no-limit')
    }
    await expect(onClose).not.toHaveBeenCalled()
  },
})

/**
 * A tall picture: shrunk to the screen's height with its shape kept, so a phone held upright
 * and a laptop both show it whole.
 *
 * @summary one tall picture
 */
export const TallPicture = meta.story({
  args: { items: [picture('1-3')] },
  play: async ({ canvas, canvasElement }) => {
    await settled()
    const picture = await canvas.findByRole('img', { name: sampleImage('1-3').alt })
    await expectWhole(picture, dialogOf(canvasElement))
    await expect(
      overlap(
        canvas.getByRole('link', { name: 'Open original' }),
        canvas.getByRole('button', { name: 'Close lightbox' }),
      ),
    ).toBe(false)
  },
})

/**
 * A small picture, 200 by 150: it keeps its own size and sits in the middle, never blown up to
 * fill the screen.
 *
 * @summary a picture smaller than the screen
 */
export const SmallPicture = meta.story({
  args: {
    items: [
      {
        key: 'small',
        image: { alt: 'A gray circle on a gray square', height: 150, src: SMALL_SRC, width: 200 },
      },
    ],
  },
  play: async ({ canvas, canvasElement }) => {
    await settled()
    const picture = await canvas.findByRole('img', { name: 'A gray circle on a gray square' })
    await expectWhole(picture, dialogOf(canvasElement))
    await expect(Math.round(rect(picture).width)).toBe(200)
    await expect(Math.round(rect(picture).height)).toBe(150)
    await expect(canvas.queryByRole('link', { name: 'Open original' })).toBeNull()
  },
})

/**
 * A gallery that opens on its second picture, with the arrows, dots and caption it has in a
 * post. The arrows and the Left and Right keys step it, and stop at the ends.
 *
 * @summary a gallery opened on its second picture
 */
export const GalleryOnSecond = meta.story({
  args: { index: 1, items: gallery(), label: 'Pictures from the trail' },
  play: async ({ canvas, canvasElement }) => {
    await settled()
    await expect(canvas.getByRole('group', { name: 'Pictures from the trail' })).toHaveAttribute(
      'aria-roledescription',
      'carousel',
    )
    await waitFor(() => expect(inView(canvasElement)).toBe('2 of 3'))
    await expectWhole(
      await canvas.findByRole('img', { name: sampleImage('16-9').alt }),
      dialogOf(canvasElement),
    )
    const next = canvas.getByRole('button', { name: 'Next page' })
    const previous = canvas.getByRole('button', { name: 'Previous page' })
    await expect(next).toHaveAttribute('aria-disabled', 'false')
    await expect(previous).toHaveAttribute('aria-disabled', 'false')
    await expect(overlap(next, canvas.getByRole('button', { name: 'Close lightbox' }))).toBe(false)

    const original = canvas.getByRole('link', { name: 'Open original' })
    await expect(original).toHaveAttribute('href', sampleImage('16-9').src)
    await interact(async () => {
      await next.click()
      await waitFor(() => expect(inView(canvasElement)).toBe('3 of 3'), { timeout: 4000 })
      await waitFor(() => expect(original).toHaveAttribute('href', sampleImage('1-1').src))
      await expect(next).toHaveAttribute('aria-disabled', 'true')

      const close = canvas.getByRole('button', { name: 'Close lightbox' })
      close.focus()
      await press('ArrowLeft', close)
      await waitFor(() => expect(inView(canvasElement)).toBe('2 of 3'), { timeout: 4000 })
      await waitFor(() => expect(original).toHaveAttribute('href', sampleImage('16-9').src))
      await press('ArrowRight', close)
      await waitFor(() => expect(inView(canvasElement)).toBe('3 of 3'), { timeout: 4000 })
      await press('ArrowRight', close)
      await expect(inView(canvasElement)).toBe('3 of 3')
      await expect(onClose).not.toHaveBeenCalled()
    })
  },
})

export const GalleryOnSecondMoves = GalleryOnSecond.extend({
  name: 'Gallery on second moves',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await GalleryOnSecond.input.play?.(context)
  }),
})

/**
 * Right to left: Right goes back a picture and Left goes on, as the gallery's strip does.
 *
 * @summary a gallery in a right-to-left page
 */
export const RightToLeft = meta.story({
  args: { index: 1, items: gallery() },
  decorators: [
    (Story) => (
      <div dir="rtl">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas, canvasElement }) => {
    await settled()
    await waitFor(() => expect(inView(canvasElement)).toBe('2 of 3'))
    const close = canvas.getByRole('button', { name: 'Close lightbox' })
    const screen = rect(dialogOf(canvasElement))
    await expect(
      Math.round(screen.right - rect(canvas.getByRole('link', { name: 'Open original' })).right),
    ).toBe(12)
    await expect(Math.round(rect(close).left - screen.left)).toBe(12)
    await interact(async () => {
      close.focus()
      await press('ArrowRight', close)
      await waitFor(() => expect(inView(canvasElement)).toBe('1 of 3'), { timeout: 4000 })
      await press('ArrowLeft', close)
      await waitFor(() => expect(inView(canvasElement)).toBe('2 of 3'), { timeout: 4000 })
    })
  },
})

export const RightToLeftMoves = RightToLeft.extend({
  name: 'Right to left moves',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await RightToLeft.input.play?.(context)
  }),
})

/**
 * A caption bar at the foot, shown only because the picture has a caption. It never reaches the
 * buttons at the top.
 *
 * @summary a picture with a caption
 */
export const Caption = meta.story({
  args: {
    items: [
      picture('3-2', {
        caption: 'The last climb before the ridge, taken an hour after sunrise.',
      }),
    ],
  },
  play: async ({ canvas }) => {
    await settled()
    const caption = await canvas.findByText(/The last climb before the ridge/)
    await expect(caption).toBeVisible()
    const close = canvas.getByRole('button', { name: 'Close lightbox' })
    await expect(overlap(caption, close)).toBe(false)
    await expect(overlap(canvas.getByRole('link', { name: 'Open original' }), close)).toBe(false)
  },
})

/**
 * A picture that fails to load shows its description in its place, on the same panel.
 *
 * @summary a picture that fails to load
 */
export const BrokenPicture = meta.story({
  args: {
    items: [
      {
        key: 'broken',
        image: {
          alt: 'A heron standing in the shallows at dawn',
          height: 3,
          src: 'data:image/jpeg;base64,AAAA',
          width: 4,
        },
      },
    ],
  },
  play: async ({ canvas }) => {
    await settled()
    const alt = await canvas.findByText('A heron standing in the shallows at dawn')
    await expect(alt).toBeVisible()
    await expect(
      canvas.queryByRole('img', { name: 'A heron standing in the shallows at dawn' }),
    ).toBeNull()
    await expect(canvas.getByRole('button', { name: 'Close lightbox' })).toBeVisible()
  },
})

/**
 * Not open: no dialog on screen and no picture in the page, so a closed viewer never holds a
 * full-size image.
 *
 * @summary a closed dialog
 */
export const Closed = meta.story({
  args: { open: false },
  play: async ({ canvasElement }) => {
    await settled()
    const dialog = dialogOf(canvasElement)
    await expect(dialog.open).toBe(false)
    await expect(dialog.querySelector('img')).toBeNull()
    await expect(dialog.querySelector('button')).toBeNull()
  },
})

/**
 * The close button closes the dialog, and `onClose` runs once.
 *
 * @summary closing with the button
 */
export const CloseWithButton = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await settled()
    const close = canvas.getByRole('button', { name: 'Close lightbox' })
    await expect(dialogOf(canvasElement).open).toBe(true)
    await interact(async () => {
      await close.click()
      await waitFor(() => expect(dialogOf(canvasElement).open).toBe(false))
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    })
  },
})

export const CloseWithButtonMoves = CloseWithButton.extend({
  name: 'Close with button moves',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await CloseWithButton.input.play?.(context)
  }),
})

/**
 * Escape closes the dialog through the same path, and `onClose` runs once.
 *
 * @summary closing with Escape
 */
export const CloseWithEscape = meta.story({
  play: async ({ canvasElement }) => {
    await settled()
    const dialog = dialogOf(canvasElement)
    await expect(dialog.open).toBe(true)
    await interact(async () => {
      if (!(await pressKey('Escape'))) dialog.requestClose()
      await waitFor(() => expect(dialog.open).toBe(false))
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1))
    })
  },
})

export const CloseWithEscapeMoves = CloseWithEscape.extend({
  name: 'Close with Escape moves',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await CloseWithEscape.input.play?.(context)
  }),
})
