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

type Side = 'top' | 'bottom'

interface Edges {
  left: number
  top: number
  right: number
  bottom: number
}

interface PlaceInput {
  anchor: Edges
  size: { width: number; height: number }
  viewport: { width: number; height: number }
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
 * Works out where a tooltip goes, for a browser that can't tether it to its button in CSS: below,
 * or above when only that side has room. It then slides along the button to stay 8px inside the
 * screen, and sets the arrow on the middle of the button.
 */
export function placeTooltip({ anchor, size, viewport }: PlaceInput): Placed {
  const { height, width } = size
  const below = anchor.bottom + GAP + height <= viewport.height - EDGE
  const side: Side = !below && anchor.top - GAP - height >= EDGE ? 'top' : 'bottom'
  const middle = (anchor.left + anchor.right) / 2
  const left = Math.max(EDGE, Math.min(middle - width / 2, viewport.width - EDGE - width))
  return {
    side,
    left,
    top: side === 'bottom' ? anchor.bottom + GAP : anchor.top - GAP - height,
    arrow: arrowAt(middle, left, width),
  }
}

/** Whether the browser tethers a popover to its anchor in CSS. */
function canAnchor() {
  return CSS.supports('position-area: block-end')
}

/** A hint popover leaves other popovers open; where it isn't known, a manual one does the same. */
function hintOrManual() {
  const probe = document.createElement('span')
  probe.popover = 'hint'
  return probe.popover === 'hint' ? 'hint' : 'manual'
}

function attach(tip: HTMLElement, anchor: HTMLElement) {
  const anchored = canAnchor()
  tip.setAttribute('popover', hintOrManual())
  tip.dataset.place = anchored ? 'anchor' : 'measured'
  if (anchored) {
    anchor.style.setProperty('anchor-name', `--${tip.id}`)
    tip.style.setProperty('--tooltip-anchor', `--${tip.id}`)
  }
  // The button's description, tied to it while the tooltip is closed too. One that only repeats
  // the name would be read twice.
  if (anchor.getAttribute('aria-label') !== tip.textContent) {
    anchor.setAttribute('aria-describedby', tip.id)
  }

  let isOpen = false
  let suppressed = false
  let openTimer: ReturnType<typeof setTimeout> | undefined
  let closeTimer: ReturnType<typeof setTimeout> | undefined
  let frame = 0

  function place() {
    const box = tip.getBoundingClientRect()
    const placed = placeTooltip({
      anchor: anchor.getBoundingClientRect(),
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
    tip.style.setProperty('--arrow-x', `${placed.arrow}px`)
  }

  /*
   * Where CSS places the tooltip, the browser decides the side, and the arrow can't ask the
   * button where it is, so both are measured.
   */
  function aim() {
    const a = anchor.getBoundingClientRect()
    const t = tip.getBoundingClientRect()
    tip.dataset.side = t.top < a.top ? 'top' : 'bottom'
    tip.style.setProperty('--arrow-x', `${arrowAt((a.left + a.right) / 2, t.left, t.width)}px`)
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
    tip.showPopover()
    isOpen = true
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
    anchor.removeAttribute('aria-describedby')
    anchor.style.removeProperty('anchor-name')
  }
}

/**
 * A short note that opens under a button: after 750ms of mouse hover, or at once on keyboard
 * focus. It closes on leaving, on blur, on a press and on Escape, and the pointer can move onto it
 * without it closing. It never opens on touch. The button stays as it is, so it works as before
 * without script: the tooltip only adds to it.
 *
 * It opens in the top layer and is tethered to the button by CSS anchor positioning, flipping
 * above and sliding to stay on screen, with an arrow that keeps pointing at the button. A browser
 * without anchor positioning gets the same from a script that measures and follows scrolling. A
 * small script measures the side and the arrow in both. The text is the button's description, not
 * its name, tied to it even while the tooltip is closed, unless it only repeats the name. Escape closes the tooltip and nothing
 * around it.
 *
 * Pass one button as `children`. It renders the tooltip right after it, so the parent keeps its
 * layout.
 *
 * @summary a short note that opens under a button on hover or keyboard focus
 */
export function Tooltip({
  children,
  text,
}: {
  /** The one button the tooltip belongs to. It must render one element. */
  children: ReactElement
  /** What the tooltip says. Keep it short. */
  text: string
}) {
  const id = `tooltip-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const tip = ref.current
    const anchor = tip?.previousElementSibling
    if (!tip || !(anchor instanceof HTMLElement)) return
    return attach(tip, anchor)
  }, [])
  return (
    <>
      {children}
      <span
        className={styles.tip}
        data-tooltip=""
        id={id}
        popover="manual"
        ref={ref}
        role="tooltip"
      >
        <span className={styles.box}>
          {text}
          <span aria-hidden="true" className={styles.arrow} />
        </span>
      </span>
    </>
  )
}
