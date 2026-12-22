'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { PictureDialog, type PictureDialogItem } from '@/components/design/media/picture-dialog'

/** The hash the viewer's history entry ends with. */
const HASH = '#lightbox'

/** The key the viewer's own history entries carry in `history.state`. */
const MARK = 'pictureViewer'

/** How long a close waits for its popstate before it stops holding the viewer shut. */
const CLOSING_MS = 1000

/** The name a lone picture gets when its link has none. */
const FALLBACK_LABEL = 'Picture'

interface View {
  index: number
  items: PictureDialogItem[]
  label: string
}

/** A file the browser may load as a picture: https, with no credentials. */
function isPictureUrl(raw: string | undefined): raw is string {
  if (!raw) return false
  const url = URL.parse(raw)
  return url !== null && url.protocol === 'https:' && !url.username && !url.password
}

function sizeOf(raw: string | undefined): number {
  const size = Number(raw)
  return Number.isFinite(size) && size > 0 ? size : 0
}

/**
 * The picture a marked link opens. Its full-size file is `data-src`, or the link's own address
 * when that is the file. The size and name come from the link's attributes, since a slide's
 * `<img>` may not be drawn yet.
 */
function pictureOf(link: HTMLAnchorElement, index: number): PictureDialogItem | null {
  const { alt, caption, height, src = link.href, width } = link.dataset
  if (!isPictureUrl(src)) return null
  return {
    caption: caption || undefined,
    image: {
      alt: alt ?? link.querySelector('img')?.alt ?? link.getAttribute('aria-label') ?? '',
      height: sizeOf(height),
      src,
      width: sizeOf(width),
    },
    key: `${index}-${src}`,
    original: src,
  }
}

/** What a click on `link` opens: its group's pictures, on the one clicked, or the link alone. */
function viewOf(link: HTMLAnchorElement): View | null {
  const group = link.closest('[data-pictures]')
  const links = group ? [...group.querySelectorAll<HTMLAnchorElement>('a[data-picture]')] : [link]
  const items: PictureDialogItem[] = []
  let index = -1
  for (const member of links) {
    const item = pictureOf(member, items.length)
    if (!item) continue
    if (member === link) index = items.length
    items.push(item)
  }
  if (index < 0) return null
  const label = group?.getAttribute('aria-label') || items[index]!.image.alt || FALLBACK_LABEL
  return { index, items, label }
}

/**
 * Opens a tapped picture full screen, in the one dialog the page shares. It listens, in the
 * capture phase, for clicks on `a[data-picture]` links (`pictureAttributes`, or a link in text
 * whose address is the picture), so the cards stay server-rendered and a link works as before
 * without JavaScript. A click another handler already cancelled is left alone, but only an
 * earlier capture handler can have done that. The marked links inside one `data-pictures` group
 * are one gallery.
 *
 * Opening adds one history entry, ending `#lightbox`. Back closes the viewer and nothing else:
 * the page, and a post open over it, stay as they were. The close button and Escape close it
 * and remove the entry with one `history.back()`. Leaving the page closes it without going back.
 *
 * @summary the full-screen picture viewer
 */
export function PictureViewer() {
  const pathname = usePathname()
  const [view, setView] = useState<View | null>(null)
  /** True while the viewer's own history entry is the current one. */
  const entry = useRef(false)
  /** Set from the close button's `history.back()` until its popstate, which can arrive late. */
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null)
  const opener = useRef<HTMLAnchorElement | null>(null)
  const openedAt = useRef(pathname)
  const here = useRef(pathname)

  useEffect(() => {
    here.current = pathname
    if (entry.current && openedAt.current !== pathname) {
      entry.current = false
      opener.current = null
      setView(null)
    }
  }, [pathname])

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        entry.current ||
        !(event.target instanceof Element)
      ) {
        return
      }
      const link = event.target.closest<HTMLAnchorElement>('a[data-picture]')
      // A covered picture or a spoiler opens once it is revealed.
      if (
        !link ||
        link.closest('details:not([open])') ||
        link.closest('[data-spoiler]')?.querySelector(':scope > input:not(:checked)')
      ) {
        return
      }
      const next = viewOf(link)
      if (!next) return
      event.preventDefault()
      // The viewer's own Back is still on the way: a viewer opened now would be closed by it.
      if (closing.current !== null) return
      opener.current = link
      openedAt.current = here.current
      entry.current = true
      // Next's `pushState` adds its own keys to this state and keeps this one.
      window.history.pushState({ [MARK]: true }, '', HASH)
      setView(next)
    }

    // A page that loads on `#lightbox` (a reload with the viewer open, or a pasted address) has
    // no viewer, so the hash goes and the entry becomes the plain page.
    if (!entry.current && window.location.hash === HASH) {
      const { [MARK]: _mark, ...state } = (window.history.state ?? {}) as Record<string, unknown>
      window.history.replaceState(state, '', window.location.pathname + window.location.search)
    }

    // Which way the reader last moved through history, where the Navigation API says. Only a
    // traversal tells: a push or a replace (Next replaces the entry it lands on, and the replaced
    // entry's index is -1) says nothing about direction. A popstate always follows its own
    // traversal, and the answer is cleared after it, so an old one never carries over. Without
    // the Navigation API the step off is always `back()`, so Forward stops at the page before the
    // dead entry.
    let forward = false
    function onEntryChange(event: Event) {
      const { from, navigationType } = event as Event & {
        from?: { index: number }
        navigationType?: string
      }
      if (navigationType !== 'traverse') return
      const index = window.navigation?.currentEntry?.index
      forward = from !== undefined && index !== undefined && from.index < index
    }
    window.navigation?.addEventListener('currententrychange', onEntryChange)

    // Back, or a jump to another entry: the entry is gone already. A closed viewer's own entry
    // that history lands on (Forward after the close button, or Back from a page the viewer was
    // left on) shows nothing, so it steps off it the way the reader was going, with `back()` or
    // `forward()` and not by rewriting the entry's URL, which a router that keeps state for each
    // entry handles worse. Entries the viewer did not push are never touched.
    function onPopState(event: PopStateEvent) {
      if (closing.current !== null) {
        clearTimeout(closing.current)
        closing.current = null
      }
      if (!entry.current) {
        const own = (event.state as Record<string, unknown> | null)?.[MARK] === true
        if (own && window.location.hash === HASH) {
          if (forward && window.navigation?.canGoForward) window.history.forward()
          else window.history.back()
        }
        forward = false
        return
      }
      entry.current = false
      setView(null)
    }

    document.addEventListener('click', onClick, true)
    window.addEventListener('popstate', onPopState)
    return () => {
      if (closing.current !== null) clearTimeout(closing.current)
      closing.current = null
      window.navigation?.removeEventListener('currententrychange', onEntryChange)
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('popstate', onPopState)
    }
  }, [])

  // The link that opened the viewer takes focus back, unless a poll has replaced it.
  useEffect(() => {
    if (view) return
    const link = opener.current
    opener.current = null
    if (link?.isConnected) link.focus({ preventScroll: true })
  }, [view])

  function onClose() {
    if (entry.current) {
      entry.current = false
      closing.current = setTimeout(() => {
        closing.current = null
      }, CLOSING_MS)
      window.history.back()
    }
    setView(null)
  }

  return (
    <PictureDialog
      index={view?.index ?? 0}
      items={view?.items ?? []}
      label={view?.label ?? FALLBACK_LABEL}
      onClose={onClose}
      open={view !== null}
    />
  )
}
