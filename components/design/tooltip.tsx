'use client'

import { useEffect, useId, useRef, type ReactElement } from 'react'

import styles from './tooltip.module.css'

/** Mouse hover has to rest this long before the tooltip opens. */
const OPEN_DELAY = 750
/** The pointer has this long to cross the gap between the button and the tooltip. */
const CLOSE_DELAY = 150
/** From the button to the tooltip, and from the tooltip to the edge of the screen. */
const GAP = 8
const EDGE = 8
/** The arrow is 8px along the tooltip's edge and 4px out of it. */
const ARROW = 8

type Side = 'top' | 'bottom' | 'left' | 'right'

interface Edges {
  left: number
  top: number
  right: number
  bottom: number
}

interface PlaceInput {
  anchor: Edges
  placement: 'bottom' | 'right'
  size: { width: number; height: number }
  viewport: { width: number; height: number }
  /** A right-to-left page puts `right` on the button's left. */
  rtl?: boolean
}

interface Placed {
  side: Side
  top: number
  left: number
  /** Where the arrow starts along the tooltip's edge, in pixels, so it points at the middle of the button. */
  arrow: number
}

/** Where the arrow starts along the tooltip's edge so that it is on `middle`, kept off the rounded corners. */
function arrowAt(middle: number, start: number, length: number) {
  return Math.max(4, Math.min(middle - start - ARROW / 2, length - ARROW - 4))
}

/**
 * Works out where a tooltip goes, for a browser that can't tether it to its button in CSS. It
 * takes the first side where the tooltip fits: below, then above; or to the right, the left, below
 * and above. It then slides along that side to stay 8px inside the screen, and sets the arrow on
 * the middle of the button.
 */
export function placeTooltip({
  anchor,
  placement,
  rtl = false,
  size,
  viewport,
}: PlaceInput): Placed {
  const { height, width } = size
  const fits: Record<Side, boolean> = {
    bottom: anchor.bottom + GAP + height <= viewport.height - EDGE,
    top: anchor.top - GAP - height >= EDGE,
    right: anchor.right + GAP + width <= viewport.width - EDGE,
    left: anchor.left - GAP - width >= EDGE,
  }
  const order: Side[] =
    placement === 'bottom'
      ? ['bottom', 'top']
      : [...(rtl ? (['left', 'right'] as const) : (['right', 'left'] as const)), 'bottom', 'top']
  const side = order.find((candidate) => fits[candidate]) ?? order[0]!
  const along = (start: number, length: number, room: number, box: number) =>
    Math.max(EDGE, Math.min(start + length / 2 - box / 2, room - EDGE - box))
  if (side === 'bottom' || side === 'top') {
    const left = along(anchor.left, anchor.right - anchor.left, viewport.width, width)
    return {
      side,
      left,
      top: side === 'bottom' ? anchor.bottom + GAP : anchor.top - GAP - height,
      arrow: arrowAt((anchor.left + anchor.right) / 2, left, width),
    }
  }
  const top = along(anchor.top, anchor.bottom - anchor.top, viewport.height, height)
  return {
    side,
    top,
    left: side === 'right' ? anchor.right + GAP : anchor.left - GAP - width,
    arrow: arrowAt((anchor.top + anchor.bottom) / 2, top, height),
  }
}

function normalize(text: string) {
  return text.replace(/\s+/g, ' ').trim()
}

/** The text a node adds to a name: its text, an image's alt text, and nothing from what is hidden. */
function textOf(node: Node, referenced = false): string {
  if (node instanceof Text) return node.data
  if (!(node instanceof Element)) return ''
  if (!referenced && node.getAttribute('aria-hidden') === 'true') return ''
  if (node instanceof HTMLImageElement) return node.alt
  return Array.from(node.childNodes, (child) => textOf(child)).join('')
}

/** The accessible name of a button or link: the text it points at, its aria-label, its content, then its title. */
function nameOf(element: HTMLElement) {
  const pointed = (element.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .map((id) => document.getElementById(id))
    .map((target) => (target ? textOf(target, true) : ''))
    .join(' ')
  return normalize(
    [pointed, element.getAttribute('aria-label') ?? '', textOf(element), element.title].find(
      (candidate) => normalize(candidate) !== '',
    ) ?? '',
  )
}

function tokens(element: Element, name: string) {
  return (element.getAttribute(name) ?? '').split(/\s+/).filter(Boolean)
}

function setTokens(element: Element, name: string, list: string[]) {
  if (list.length > 0) element.setAttribute(name, list.join(' '))
  else element.removeAttribute(name)
}

/** The tooltip that is open, so opening another can close it. */
let current: (() => void) | null = null

/** Whether the browser tethers a popover to its anchor in CSS, and answers a flip with a query. */
function canAnchor() {
  return CSS.supports('position-area: block-end') && CSS.supports('container-type: anchored')
}

/** A hint popover leaves other popovers open; where it isn't known, a manual one does the same. */
function hintOrManual() {
  const probe = document.createElement('span')
  probe.popover = 'hint'
  return probe.popover === 'hint' ? 'hint' : 'manual'
}

function attach(tip: HTMLElement, anchor: HTMLElement, placement: 'bottom' | 'right') {
  const anchored = canAnchor()
  tip.setAttribute('popover', hintOrManual())
  tip.dataset.place = anchored ? 'anchor' : 'measured'

  let anchorName = ''
  let inlineAnchorName = ''
  if (anchored) {
    anchorName = `--${tip.id}`
    inlineAnchorName = anchor.style.getPropertyValue('anchor-name')
    const existing = getComputedStyle(anchor).getPropertyValue('anchor-name').trim()
    anchor.style.setProperty(
      'anchor-name',
      existing && existing !== 'none' ? `${existing}, ${anchorName}` : anchorName,
    )
    tip.style.setProperty('--tooltip-anchor', anchorName)
  }

  /*
   * Text that repeats the button's name is hidden from screen readers. Anything else is the
   * button's description, tied to it while the tooltip is closed too.
   */
  function describe() {
    const others = tokens(anchor, 'aria-describedby').filter((id) => id !== tip.id)
    const name = nameOf(anchor)
    if (name !== '' && name === normalize(tip.textContent ?? '')) {
      tip.setAttribute('aria-hidden', 'true')
      tip.removeAttribute('role')
      setTokens(anchor, 'aria-describedby', others)
    } else {
      tip.removeAttribute('aria-hidden')
      tip.setAttribute('role', 'tooltip')
      setTokens(anchor, 'aria-describedby', [...others, tip.id])
    }
  }
  describe()

  let isOpen = false
  let suppressed = false
  let openTimer: ReturnType<typeof setTimeout> | undefined
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  let frame = 0

  function place() {
    const box = tip.getBoundingClientRect()
    const placed = placeTooltip({
      anchor: anchor.getBoundingClientRect(),
      placement,
      rtl: getComputedStyle(anchor).direction === 'rtl',
      size: { width: box.width, height: box.height },
      viewport: {
        // The page's own width, without a scrollbar's.
        width: document.documentElement.clientWidth || window.innerWidth,
        height: document.documentElement.clientHeight || window.innerHeight,
      },
    })
    tip.style.top = `${placed.top}px`
    tip.style.left = `${placed.left}px`
    tip.dataset.side = placed.side
    const vertical = placed.side === 'top' || placed.side === 'bottom'
    tip.style.setProperty(vertical ? '--arrow-x' : '--arrow-y', `${placed.arrow}px`)
  }

  /*
   * Where CSS places the tooltip, the browser decides the side, and the arrow can't ask the
   * button where it is, so its offset along both axes is measured: the side then picks the axis.
   */
  function aim() {
    const a = anchor.getBoundingClientRect()
    const t = tip.getBoundingClientRect()
    tip.style.setProperty('--arrow-x', `${arrowAt((a.left + a.right) / 2, t.left, t.width)}px`)
    tip.style.setProperty('--arrow-y', `${arrowAt((a.top + a.bottom) / 2, t.top, t.height)}px`)
  }

  function follow() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      if (!isOpen) return
      if (anchored) aim()
      else place()
    })
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== 'Escape') return
    // The key is spent here, so a dialog or sheet around the button stays open.
    event.preventDefault()
    event.stopPropagation()
    close()
  }

  function open() {
    clearTimeout(openTimer)
    clearTimeout(closeTimer)
    if (isOpen) return
    if (current) current()
    describe()
    tip.showPopover()
    isOpen = true
    current = close
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('scroll', follow, { capture: true, passive: true })
    window.addEventListener('resize', follow)
    if (anchored) aim()
    else place()
  }

  function close() {
    clearTimeout(openTimer)
    clearTimeout(closeTimer)
    if (!isOpen) return
    isOpen = false
    if (current === close) current = null
    tip.hidePopover()
    window.removeEventListener('keydown', onKeyDown, true)
    cancelAnimationFrame(frame)
    frame = 0
    window.removeEventListener('scroll', follow, true)
    window.removeEventListener('resize', follow)
  }

  function closeSoon() {
    clearTimeout(closeTimer)
    if (isOpen) closeTimer = setTimeout(close, CLOSE_DELAY)
  }

  function isMouse(event: Event) {
    return (event as PointerEvent).pointerType === 'mouse'
  }

  function onEnter(event: Event) {
    if (!isMouse(event)) return
    clearTimeout(closeTimer)
    clearTimeout(openTimer)
    if (!isOpen && !suppressed) openTimer = setTimeout(open, OPEN_DELAY)
  }

  function onLeave(event: Event) {
    if (!isMouse(event)) return
    suppressed = false
    clearTimeout(openTimer)
    closeSoon()
  }

  function onPress() {
    suppressed = true
    close()
  }

  function onFocus() {
    let byKeyboard = true
    try {
      byKeyboard = anchor.matches(':focus-visible')
    } catch {
      // A browser that can't ask treats every focus as one from the keyboard.
    }
    if (byKeyboard) open()
  }

  function onToggle(event: Event) {
    if ((event as ToggleEvent).newState === 'closed') close()
  }

  const onTipEnter = (event: Event) => {
    if (isMouse(event)) clearTimeout(closeTimer)
  }
  const onTipLeave = (event: Event) => {
    if (isMouse(event)) closeSoon()
  }

  anchor.addEventListener('pointerenter', onEnter)
  anchor.addEventListener('pointerleave', onLeave)
  anchor.addEventListener('pointerdown', onPress)
  anchor.addEventListener('click', onPress)
  anchor.addEventListener('focusin', onFocus)
  anchor.addEventListener('focusout', close)
  tip.addEventListener('pointerenter', onTipEnter)
  tip.addEventListener('pointerleave', onTipLeave)
  tip.addEventListener('toggle', onToggle)

  return () => {
    close()
    anchor.removeEventListener('pointerenter', onEnter)
    anchor.removeEventListener('pointerleave', onLeave)
    anchor.removeEventListener('pointerdown', onPress)
    anchor.removeEventListener('click', onPress)
    anchor.removeEventListener('focusin', onFocus)
    anchor.removeEventListener('focusout', close)
    tip.removeEventListener('pointerenter', onTipEnter)
    tip.removeEventListener('pointerleave', onTipLeave)
    tip.removeEventListener('toggle', onToggle)
    setTokens(
      anchor,
      'aria-describedby',
      tokens(anchor, 'aria-describedby').filter((id) => id !== tip.id),
    )
    if (anchored) {
      if (inlineAnchorName) anchor.style.setProperty('anchor-name', inlineAnchorName)
      else anchor.style.removeProperty('anchor-name')
    }
  }
}

/**
 * A short note that opens beside a button or link: after 750ms of mouse hover, or at once on
 * keyboard focus. It closes on leaving, on blur and on Escape, and the pointer can move onto it
 * without it closing. It never opens on touch, and only one is open at a time. The button stays
 * as it is, so it works as before without script: the tooltip only adds to it.
 *
 * It opens in the top layer and is tethered to the button by CSS anchor positioning, flipping and
 * sliding to stay on screen, with an arrow that keeps pointing at the button. A browser without
 * anchor positioning gets the same from a script that measures and follows scrolling. A small
 * script measures where the arrow goes in both. Text
 * that repeats the button's name is hidden from screen readers; other text is the button's
 * description, tied to it even while the tooltip is closed. Escape closes the tooltip and nothing
 * around it.
 *
 * Pass one button or link as `children`. It renders the tooltip right after it, so the parent
 * keeps its layout. `placement="right"` puts it at the button's end side, which is the left in a
 * right-to-left page.
 *
 * @summary a short note that opens beside a button or link on hover or keyboard focus
 */
export function Tooltip({
  children,
  placement = 'bottom',
  text,
}: {
  /** The one button or link the tooltip belongs to. It must render one element. */
  children: ReactElement
  /** Below the button, or beside it. Either flips when there is no room. */
  placement?: 'bottom' | 'right'
  /** What the tooltip says. Keep it to a phrase. */
  text: string
}) {
  const id = `tooltip-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const tip = ref.current
    const anchor = tip?.previousElementSibling
    if (!tip || !(anchor instanceof HTMLElement)) return
    return attach(tip, anchor, placement)
  }, [placement, text])
  return (
    <>
      {children}
      <span
        className={styles.tip}
        data-placement={placement}
        data-tooltip=""
        id={id}
        popover="manual"
        ref={ref}
      >
        <span className={styles.box}>
          {text}
          <span aria-hidden="true" className={styles.arrow} />
        </span>
      </span>
    </>
  )
}
