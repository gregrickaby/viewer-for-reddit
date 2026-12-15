'use client'

import { useEffect, useRef } from 'react'

import styles from './swipe-back.module.css'

/** Safari's own back swipe starts this close to the left edge. */
const EDGE = 24
/** How far the finger moves before the swipe counts as sideways or not. */
const LOCK = 10
/** How far a slow swipe goes before letting go goes back. */
const DISTANCE = 80
/** A flick this far, at least this fast in px/ms, also goes back. */
const FLICK = 40
const FLICK_SPEED = 0.5

/** Touches here belong to the element: fields, players, dialogs, the nav drawer. */
const OWNS_TOUCH =
  'input, textarea, select, video, audio, [contenteditable], dialog[open], [popover]'

/** Whether going back stays in the app, the way the back link checks. */
function canGoBack() {
  const navigation = window.navigation
  const index = navigation?.currentEntry?.index ?? 0
  return index > 0 && navigation!.entries()[index - 1]?.sameDocument === true
}

/** Whether `target` sits in something that scrolls sideways, such as a gallery. */
function inSidewaysScroller(target: Element) {
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth && /auto|scroll/.test(getComputedStyle(el).overflowX)) {
      return true
    }
  }
  return false
}

/**
 * Goes back when you swipe right from anywhere on the page, like a native iOS
 * app; Safari only does it from the left edge. An arrow follows the finger and
 * fills in once letting go will go back. Renders only that arrow.
 */
export function SwipeBack() {
  const arrow = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let start: { x: number; y: number; time: number } | null = null
    let sideways = false
    let ready = false

    const show = (progress: number) => {
      arrow.current?.style.setProperty('--swipe', String(progress))
      arrow.current?.toggleAttribute('data-ready', ready)
    }

    const reset = () => {
      start = null
      sideways = false
      ready = false
      show(0)
    }

    const onStart = (event: TouchEvent) => {
      reset()
      const point = event.touches[0]
      const target = event.target
      if (event.touches.length !== 1 || !point || !(target instanceof Element)) return
      if (point.clientX < EDGE || target.closest(OWNS_TOUCH) || inSidewaysScroller(target)) return
      if (!canGoBack()) return
      start = { x: point.clientX, y: point.clientY, time: performance.now() }
    }

    const onMove = (event: TouchEvent) => {
      const point = event.touches[0]
      if (!start || !point) return
      const dx = point.clientX - start.x
      const dy = point.clientY - start.y
      if (!sideways) {
        if (Math.abs(dx) < LOCK && Math.abs(dy) < LOCK) return
        if (dx <= 0 || dx < Math.abs(dy) * 1.5) {
          reset()
          return
        }
        sideways = true
      }
      const speed = dx / Math.max(performance.now() - start.time, 16)
      ready = dx >= DISTANCE || (dx >= FLICK && speed >= FLICK_SPEED)
      show(Math.min(Math.max(dx, 0) / DISTANCE, 1))
    }

    const onEnd = () => {
      const goBack = sideways && ready
      reset()
      if (goBack) window.history.back()
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', reset)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', reset)
    }
  }, [])

  return (
    <div aria-hidden="true" className={styles.arrow} ref={arrow}>
      <svg height="20" viewBox="0 0 20 20" width="20">
        <path d="M16 10H4M9.5 4.5 4 10l5.5 5.5" />
      </svg>
    </div>
  )
}
