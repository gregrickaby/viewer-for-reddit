'use client'

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

import {
  Gallery,
  GAP,
  NEXT_PAGE,
  PREVIOUS_PAGE,
  type GalleryImage,
} from '@/components/design/media/gallery'
import { Icon } from '@/components/design/ui/icon'

import styles from './picture-dialog.module.css'

export interface PictureDialogItem {
  /** The text under the picture. */
  caption?: string
  image: GalleryImage
  /** A stable key, such as the media id. */
  key: string
  /** The picture's own file, which opens in a new tab from "Open original". */
  original?: string
}

/**
 * A native modal dialog that shows one picture, or a gallery, full screen. Each picture is drawn
 * whole, never past its own size, and the page keeps its pinch zoom. It shows nothing and loads
 * nothing until `open`. The dialog closes itself (the button, Escape, the browser's own close
 * gesture) and reports it through `onClose`, so the caller sets `open` back to false.
 *
 * @summary a full-screen view of a picture or a gallery
 */
export function PictureDialog({
  index = 0,
  items,
  label,
  onClose,
  open,
}: {
  /** The picture the dialog opens on. */
  index?: number
  /** The pictures, in order. */
  items: PictureDialogItem[]
  /** The accessible name of the dialog. */
  label: string
  /** Runs when the dialog closes itself, by any route. */
  onClose: () => void
  /** Shows the dialog. */
  open: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!open) {
      if (dialog.open) dialog.close()
      return
    }
    if (!dialog.open) dialog.showModal()
    const strip = dialog.querySelector('[aria-roledescription="slide"]')?.parentElement
    if (!strip) return
    const sign = getComputedStyle(dialog).direction === 'rtl' ? -1 : 1
    strip.scrollTo({ behavior: 'instant', left: sign * index * (strip.clientWidth + GAP), top: 0 })
  }, [index, open])

  // The gallery steps itself when its own strip has focus; everywhere else the keys press its arrows.
  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    const forward = (event.key === 'ArrowRight') !== rtl
    const arrow = event.currentTarget.querySelector<HTMLButtonElement>(
      `button[aria-label="${forward ? NEXT_PAGE : PREVIOUS_PAGE}"]`,
    )
    if (!arrow) return
    event.preventDefault()
    arrow.click()
  }

  return (
    <dialog
      aria-label={label}
      className={styles.dialog}
      onClose={() => {
        if (open) onClose()
      }}
      onKeyDown={onKeyDown}
      ref={ref}
    >
      {open ? (
        <Content index={index} items={items} label={label} onClose={() => ref.current?.close()} />
      ) : null}
    </dialog>
  )
}

/** The close button, "Open original" and the gallery. It lives only while the dialog is open. */
function Content({
  index,
  items,
  label,
  onClose,
}: {
  index: number
  /** The pictures, in order. */
  items: PictureDialogItem[]
  label: string
  onClose: () => void
}) {
  const [page, setPage] = useState(index)
  const original = items[Math.min(page, items.length - 1)]?.original
  return (
    <>
      <button aria-label="Close lightbox" className={styles.close} onClick={onClose} type="button">
        <Icon name="close" size={20} />
      </button>
      {original ? (
        <a className={styles.original} href={original} rel="noopener nofollow ugc" target="_blank">
          Open original
        </a>
      ) : null}
      <div className={styles.stage}>
        <Gallery
          fill
          initialPage={index}
          items={items.map(({ caption, image, key }) => ({ caption, image, key }))}
          label={label}
          onPageChange={setPage}
          sizes="100vw"
        />
      </div>
    </>
  )
}
