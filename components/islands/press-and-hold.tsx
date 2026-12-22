'use client'

import { useEffect } from 'react'

/** Gray only after this long, so a scroll never flashes. */
const PRESS_MS = 120
/** The sheet opens after this long. */
const HOLD_MS = 500
/** Moving this far is a scroll or a swipe, not a hold. */
const SLOP = 10
/** How long after the finger lifts a click still counts as that lift. */
const CLICK_MS = 500

/** A post card in a feed: the design components mark it. */
const CARD = 'article[data-holdable]'
/** What keeps the phone's own behavior inside a card, besides links to somewhere else. */
const CONTROLS =
  'button, summary, input, select, textarea, label, video, [role="slider"], [popover]'

/** The card a touch on `target` holds, or null when the phone's own behavior stays. */
function cardOf(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element) || target.closest(CONTROLS)) return null
  const card = target.closest<HTMLElement>(CARD)
  const link = target.closest('a[href]')
  if (!card || !link || link.hasAttribute('data-card-link')) return card
  // A picture or gallery item links to the post too, so it is the card.
  const post = card.querySelector('a[data-card-link]')?.getAttribute('href')
  return link.getAttribute('href') === post ? card : null
}

/** The post's "..." button. */
function triggerOf(card: HTMLElement) {
  return card.querySelector<HTMLButtonElement>('button[popovertarget^="post-menu-"]')
}

/**
 * Press and hold on a feed post: gray after 0.12s, and at 0.5s the same "Options" sheet as its
 * "..." button. Moving 10px, scrolling or a second finger cancels, and lifting after the sheet
 * opened doesn't open the post. One listener for the page, so appended posts work too.
 *
 * @summary press and hold on feed posts
 */
export function PressAndHold() {
  useEffect(() => {
    let press: { card: HTMLElement; x: number; y: number; opened: boolean } | null = null
    let grayTimer: ReturnType<typeof setTimeout> | undefined
    let holdTimer: ReturnType<typeof setTimeout> | undefined
    let swallowUntil = 0

    function cancel() {
      clearTimeout(grayTimer)
      clearTimeout(holdTimer)
      if (press && !press.opened) press.card.removeAttribute('data-pressing')
      press = null
    }

    function open() {
      if (!press) return
      const { card } = press
      const trigger = triggerOf(card)
      const panel = card.querySelector<HTMLElement>(
        `[id="${trigger?.getAttribute('popovertarget')}"]`,
      )
      if (!trigger || !panel) return cancel()
      press.opened = true
      card.removeAttribute('data-pressing')
      card.setAttribute('data-held', '')
      function onToggle(event: Event) {
        if ((event as ToggleEvent).newState !== 'closed') return
        card.removeAttribute('data-held')
        panel!.removeEventListener('toggle', onToggle)
      }
      panel.addEventListener('toggle', onToggle)
      // A click, so the sheet has its button to anchor to and to give focus back to.
      trigger.click()
    }

    function onStart(event: TouchEvent) {
      cancel()
      // A new touch is no longer the lift whose click is swallowed.
      swallowUntil = 0
      if (event.touches.length !== 1) return
      const card = cardOf(event.target)
      if (!card || !triggerOf(card)) return
      const { clientX: x, clientY: y } = event.touches[0]!
      press = { card, x, y, opened: false }
      grayTimer = setTimeout(() => card.setAttribute('data-pressing', ''), PRESS_MS)
      holdTimer = setTimeout(open, HOLD_MS)
    }

    function onMove(event: TouchEvent) {
      if (!press || press.opened) return
      const touch = event.touches[0]!
      if (Math.hypot(touch.clientX - press.x, touch.clientY - press.y) >= SLOP) cancel()
    }

    function onEnd(event: TouchEvent) {
      if (press?.opened) {
        // No click from this lift, on the post or on the sheet that is now over it.
        if (event.cancelable) event.preventDefault()
        swallowUntil = Date.now() + CLICK_MS
      }
      cancel()
    }

    function onClick(event: MouseEvent) {
      if (Date.now() >= swallowUntil) return
      swallowUntil = 0
      event.preventDefault()
      event.stopPropagation()
    }

    // Android's own long press asks for this at about the same moment.
    function onContextMenu(event: Event) {
      if (press) event.preventDefault()
    }

    function onScroll() {
      if (press && !press.opened) cancel()
    }

    const passive = { passive: true }
    document.addEventListener('touchstart', onStart, passive)
    document.addEventListener('touchmove', onMove, passive)
    document.addEventListener('touchend', onEnd)
    document.addEventListener('touchcancel', cancel)
    document.addEventListener('click', onClick, true)
    document.addEventListener('contextmenu', onContextMenu)
    // Capture: a post opened over the page scrolls on its own, and scroll doesn't bubble.
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => {
      cancel()
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', cancel)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('contextmenu', onContextMenu)
      document.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [])

  return null
}
