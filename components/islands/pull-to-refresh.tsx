'use client'

import { usePathname } from 'next/navigation'
import { useOffline } from 'next/offline'
import { useEffect, useEffectEvent, useRef, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'

import { PullRefresh, type PullState } from '@/components/design/feed/pull-refresh'
import { isPostOpen } from '@/components/islands/post-open'
import {
  gapFor,
  pullRead,
  READY_GAP,
  registerRefresh,
  type PullRead,
} from '@/lib/browser/pull-refresh'
import { scrollRoot } from '@/lib/browser/scroll-root'
import { toast } from '@/lib/browser/toasts'

/** How far the finger travels before the drag counts as a pull and not as something else. */
const SLOP = 8
/** How long "Updated" stays. */
const UPDATED_MS = 1000
/** As long as the gap takes to close (pull-refresh.module.css). */
const CLOSE_MS = 200
/** This long with no scroll event, the scrolling and any momentum are over. */
const SCROLL_IDLE_MS = 150
const UNREACHABLE = "Couldn't reach the server. Try again."

interface Drag {
  x: number
  y: number
  /** The element that scrolls, or null for the window. */
  scroller: HTMLElement | null
  /** Reads what is on screen again. */
  read: PullRead
  locked: boolean
  ready: boolean
}

interface Gap {
  state: PullState
  height: number
  settling: boolean
  /** Where the gap is drawn: a box put at the top of `parent`, the scroller's content. */
  host: HTMLElement
  parent: Element
}

/** An app on the home screen. In a browser tab the browser has its own pull to refresh. */
function isInstalled(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  )
}

/** A sheet, menu, dialog or full-screen picture is open, or someone is typing. */
function isBusy(): boolean {
  if (document.querySelector('dialog[open]') || document.fullscreenElement) return true
  // The toaster is a manual popover, so it doesn't count.
  const panels = [...document.querySelectorAll('[popover="auto"]')]
  if (panels.some((panel) => panel.matches(':popover-open'))) return true
  const active = document.activeElement
  return (
    active instanceof HTMLElement &&
    (active.matches('input, textarea, select') || active.isContentEditable)
  )
}

/** The scroller of the post open over the page. A hidden page can keep one in the document. */
function openPost(): HTMLElement | null | undefined {
  if (!isPostOpen()) return null
  return [...document.querySelectorAll('[data-post-stack] [data-scroll-root]')]
    .map((el) => scrollRoot(el))
    .find((el) => el?.checkVisibility())
}

/** Whether the touch is at the very top of what it scrolls. */
function atTop(target: Element, scroller: HTMLElement | null): boolean {
  // A box inside the page that is scrolled down takes the drag itself.
  for (let el: Element | null = target; el && el !== scroller; el = el.parentElement) {
    if (el !== document.documentElement && el !== document.body && el.scrollTop > 0) return false
  }
  return (scroller ? scroller.scrollTop : window.scrollY) <= 0
}

/** Where the gap's box sits: what scrolls it, how far, and the gap's rendered height. */
function measure(box: HTMLElement | null) {
  const drawn = box?.firstElementChild
  if (!box?.isConnected || !(drawn instanceof HTMLElement)) return null
  const scroller = scrollRoot(box.parentElement)
  const top = scroller ? scroller.scrollTop : window.scrollY
  return { box, scroller, top, height: drawn.offsetHeight }
}

/** Scrolled far enough that the gap can go with the content staying where it is. */
function isPast({ top, height }: { top: number; height: number }) {
  return top > 0 && top >= height
}

/**
 * Pull to refresh in the installed app, on feeds, the reader's lists and an opened post: a
 * finger dragged down from the very top opens a gap, and letting go past 64px reads the page
 * again, once per pull: a post reads only its thread, a feed only its first page, a list page
 * only its list (`Pulled`). A failed, refused or dropped read closes the gap, keeps the page and
 * says so in a toast.
 *
 * The account menu's Refresh (`RefreshRow`) does the same, in a browser tab too.
 *
 * The gap counts towards the reader's place, so once they scroll away from it, or open a link
 * while scrolled, it goes and the scroll position moves back by its height. It never moves
 * under a finger.
 *
 * @summary pull to refresh in the installed app, and the menu's Refresh
 */
export function PullToRefresh() {
  const pathname = usePathname()
  const offline = useOffline()
  const [gap, setGap] = useState<Gap | null>(null)
  const [message, setMessage] = useState('')
  const [, startTransition] = useTransition()
  // A new page starts without the old gap.
  const [shownOn, setShownOn] = useState(pathname)
  if (shownOn !== pathname) {
    setShownOn(pathname)
    setGap(null)
    setMessage('')
  }
  const drag = useRef<Drag | null>(null)
  /** A refresh is on its way, or waiting for the connection to come back. */
  const running = useRef(false)
  /** The gap was closed on a dropped connection, so the answer has nothing left to show. */
  const abandoned = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** The gap's box while it is in the page. */
  const shownBox = useRef<HTMLElement>(null)
  const touching = useRef(false)
  /** The gap was due to close while a finger was down. */
  const owed = useRef(false)
  /** The height the gap was headed for when it was stopped part way. */
  const held = useRef<number>(null)
  /** Waiting for the scroll to stop. */
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const resumeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  /** Takes the gap out at once, leaving the scroll at `top`. */
  function drop(
    { box, scroller }: { box: HTMLElement; scroller: HTMLElement | null },
    top: number,
  ) {
    clearTimeout(timer.current)
    clearTimeout(idle.current)
    idle.current = undefined
    owed.current = false
    held.current = null
    box.remove()
    // A position, not a distance: where the browser anchors the scroll, this changes nothing.
    ;(scroller ?? window).scrollTo({ top, behavior: 'instant' })
    setGap(null)
  }

  function close() {
    drag.current = null
    clearTimeout(timer.current)
    if (touching.current) {
      owed.current = true
      return
    }
    // This close replaces whatever height a hold meant to go back to.
    held.current = null
    const at = measure(shownBox.current)
    // Still scrolling: a position set now can be lost to momentum, so wait for the scroll to end.
    if (at && isPast(at)) {
      if (idle.current === undefined) return drop(at, at.top - at.height)
      owed.current = true
      return
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setGap(null)
    setGap((current) => current && { ...current, height: 0, settling: true })
    timer.current = setTimeout(() => setGap(null), CLOSE_MS)
  }

  function fail(error: string) {
    setMessage('')
    close()
    toast({ tone: 'error', message: error })
  }

  /** `reveal` runs before a new answer is drawn, for a reader who was left where they were. */
  function refresh(read: PullRead, reveal?: () => void) {
    if (!navigator.onLine || offline) return fail(UNREACHABLE)
    running.current = true
    abandoned.current = false
    // Nothing is announced yet: only how it ends.
    setMessage('')
    setGap(
      (current) =>
        current && { ...current, state: 'refreshing', height: READY_GAP, settling: true },
    )
    const address = window.location.href
    startTransition(async () => {
      // A dropped connection waits and retries (`useOffline`), so this can answer much later.
      // Rejects only for a redirect, which says enough itself.
      const answer = await read().catch(() => null)
      startTransition(() => {
        running.current = false
        if (!answer) return close()
        // The reader was already told it failed, or has moved on: nothing is drawn.
        if (abandoned.current) return
        // A new sort or tab keeps this page, so its gap has to close here.
        if (window.location.href !== address) return close()
        if (answer.error) return fail(answer.error)
        reveal?.()
        answer.apply()
        setMessage('Updated')
        setGap((current) => current && { ...current, state: 'updated' })
        timer.current = setTimeout(close, UPDATED_MS)
      })
    })
  }

  const onOffline = useEffectEvent(() => {
    if (!running.current || abandoned.current) return
    abandoned.current = true
    fail(UNREACHABLE)
  })

  useEffect(() => {
    if (offline) onOffline()
  }, [offline])

  // Refresh in the account menu, for those who can't pull. A pull starts at the top. A reader
  // further down stays there until there is something new to show at the top.
  const onAsk = useEffectEvent(() => {
    const read = pullRead(isPostOpen())
    if (running.current || !read) return
    clearTimeout(timer.current)
    const post = openPost()
    const parent = post ?? document.querySelector('main')
    const open = () => {
      if (!parent) return
      const host = document.createElement('div')
      setGap({ state: 'refreshing', height: READY_GAP, settling: true, host, parent })
    }
    if ((post ? post.scrollTop : window.scrollY) <= 0) {
      open()
      return refresh(read)
    }
    setGap(null)
    refresh(read, () => {
      ;(post ?? window).scrollTo({ top: 0, behavior: 'instant' })
      open()
    })
  })

  useEffect(() => registerRefresh(() => onAsk()), [])

  /** Stops a gap that is changing height where it is. */
  function hold() {
    const at = measure(shownBox.current)
    if (!at || !gap?.settling || held.current !== null) return
    held.current = gap.height
    if (gap.height === 0) {
      clearTimeout(timer.current)
      owed.current = true
    }
    setGap((current) => current && { ...current, height: at.height, settling: false })
  }

  /** Carries on with what a finger or a scroll held up. */
  function resume() {
    if (touching.current) return
    const height = held.current
    held.current = null
    if (owed.current) {
      owed.current = false
      close()
    } else if (height !== null) {
      setGap((current) => current && { ...current, height, settling: true })
    }
  }

  function settle() {
    idle.current = undefined
    if (touching.current) return
    const at = measure(shownBox.current)
    if (!at) return
    if (isPast(at)) drop(at, at.top - at.height)
    else resume()
  }

  function awaitScrollEnd() {
    clearTimeout(idle.current)
    idle.current = setTimeout(settle, SCROLL_IDLE_MS)
  }

  const onScroll = useEffectEvent((event: Event) => {
    const at = measure(shownBox.current)
    if (!at || event.target !== (at.scroller ?? document) || at.top <= 0) return
    hold()
    awaitScrollEnd()
  })

  const onRelease = useEffectEvent(() => {
    touching.current = false
    // Later, so a tap's click lands on what was under the finger.
    clearTimeout(resumeTimer.current)
    resumeTimer.current = setTimeout(resume, CLOSE_MS)
    if (measure(shownBox.current)) awaitScrollEnd()
  })

  const onHold = useEffectEvent((event: TouchEvent) => {
    const target = event.target
    if (!target) return
    if (event.touches.length === 1) {
      touching.current = true
      clearTimeout(idle.current)
      idle.current = undefined
      clearTimeout(resumeTimer.current)
      hold()
    } else if (!touching.current) return
    // On the target: a touch ends there even after a new answer has taken it off the page.
    // A later finger is listened to as well: it can be the last one to lift.
    const end = ((left: TouchEvent) => {
      if (left.touches.length > 0) return
      target.removeEventListener('touchend', end)
      target.removeEventListener('touchcancel', end)
      onRelease()
    }) as EventListener
    target.addEventListener('touchend', end)
    target.addEventListener('touchcancel', end)
  })

  // Runs before the link navigates, so the place saved for Back doesn't count the gap.
  const onLink = useEffectEvent((event: MouseEvent) => {
    if (!(event.target instanceof Element) || !event.target.closest('a[href]')) return
    const at = measure(shownBox.current)
    if (!at || at.top <= 0) return
    touching.current = false
    drop(at, Math.max(0, at.top - at.height))
  })

  const onStart = useEffectEvent((event: TouchEvent) => {
    if (event.touches.length !== 1) {
      if (drag.current?.locked) close()
      drag.current = null
      return
    }
    const target = event.target
    if (running.current || !(target instanceof Element)) return
    // Pinch-zoomed, the drag pans the screen.
    if ((window.visualViewport?.scale ?? 1) > 1 || isBusy()) return
    const scroller = scrollRoot(target)
    // With a post open over the page, only the post is being read.
    const post = openPost()
    if (post && scroller !== post) return
    if (!atTop(target, scroller)) return
    // With a post open over a feed, only the post can be read again.
    const read = pullRead(isPostOpen())
    if (!read) return
    const { clientX: x, clientY: y } = event.touches[0]!
    drag.current = { x, y, scroller, read, locked: false, ready: false }
  })

  const onMove = useEffectEvent((event: TouchEvent) => {
    const current = drag.current
    if (!current) return
    // A sheet can open under a finger that stayed on a post (press and hold).
    if (event.touches.length !== 1 || !event.cancelable || isBusy()) {
      drag.current = null
      return close()
    }
    const dx = event.touches[0]!.clientX - current.x
    const dy = event.touches[0]!.clientY - current.y
    if (!current.locked) {
      // Upward is a scroll and sideways is swipe back: neither is touched.
      if (dy < 0 || Math.abs(dx) > dy) {
        if (Math.hypot(dx, dy) > 0) drag.current = null
        return
      }
      event.preventDefault()
      if (dy < SLOP) return
      current.locked = true
      clearTimeout(timer.current)
      // This finger is pulling the gap, so nothing is held for it.
      touching.current = false
      owed.current = false
      held.current = null
    }
    event.preventDefault()
    const height = gapFor(dy)
    current.ready = height >= READY_GAP
    const parent = current.scroller ?? document.querySelector('main')
    if (!parent) return
    setGap((open) => ({
      state: current.ready ? 'ready' : 'pulling',
      height,
      settling: false,
      host: open?.parent === parent ? open.host : document.createElement('div'),
      parent,
    }))
  })

  const onEnd = useEffectEvent((event: TouchEvent) => {
    const current = drag.current
    drag.current = null
    if (!current?.locked) return
    if (event.type === 'touchend' && current.ready) refresh(current.read)
    else close()
  })

  useEffect(() => {
    if (!isInstalled()) return
    document.addEventListener('touchstart', onStart, { passive: true })
    // Not passive: it holds back the browser's own scroll while the gap follows the finger.
    document.addEventListener('touchmove', onMove, { passive: false })
    document.addEventListener('touchend', onEnd)
    document.addEventListener('touchcancel', onEnd)
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
      document.removeEventListener('touchend', onEnd)
      document.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  // The box sits at the top of the scroller only while there is a gap to show.
  const host = gap?.host
  const parent = gap?.parent
  useEffect(() => {
    if (!host || !parent) return
    parent.prepend(host)
    shownBox.current = host
    return () => {
      shownBox.current = null
      owed.current = false
      held.current = null
      host.remove()
    }
  }, [host, parent])

  // A browser tab has no pull, but the menu's Refresh opens the same gap.
  useEffect(() => {
    // Capture: a post's own scroll doesn't bubble, and a link's click is read before it's followed.
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    document.addEventListener('touchstart', onHold, { passive: true })
    document.addEventListener('click', onLink, { capture: true })
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true })
      document.removeEventListener('touchstart', onHold)
      document.removeEventListener('click', onLink, { capture: true })
    }
  }, [])

  useEffect(
    () => () => {
      clearTimeout(timer.current)
      clearTimeout(idle.current)
      clearTimeout(resumeTimer.current)
    },
    [],
  )

  return (
    <>
      <span className="visually-hidden" role="status">
        {message}
      </span>
      {gap
        ? createPortal(
            <PullRefresh height={gap.height} settling={gap.settling} state={gap.state} />,
            gap.host,
          )
        : null}
    </>
  )
}
