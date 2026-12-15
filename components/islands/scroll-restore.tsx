'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'

const WAIT_MS = 2000

/** A path and query in one form, so React's route and a history entry's URL compare equal. */
function routeKey(pathname: string, search: string) {
  let path = pathname
  try {
    path = decodeURI(pathname)
  } catch {
    // A malformed escape: compare the raw path.
  }
  const query = new URLSearchParams(search).toString()
  return query ? `${path}?${query}` : path
}

/**
 * Puts the page back where it was when you go back or forward to it. Safari 27
 * on iOS leaves same-document history returns at the top, even with the feed
 * kept in the DOM. Saves `scrollY` per history entry as you leave it, and on
 * return scrolls there once that page is on screen and tall enough. Renders
 * nothing.
 */
export function ScrollRestore() {
  const pathname = usePathname()
  const search = useSearchParams().toString()
  // The route React has on screen; history moves before the page does.
  const shown = useRef(routeKey(pathname, search))
  useEffect(() => {
    shown.current = routeKey(pathname, search)
  }, [pathname, search])

  useEffect(() => {
    const navigation = window.navigation
    if (!navigation) return

    const positions = new Map<string, number>()
    /** The entry waiting for its restore; leaving it early keeps its saved spot. */
    let pending: string | null = null
    let frame = 0

    const stop = () => {
      cancelAnimationFrame(frame)
      pending = null
    }

    const save = (event: NavigateEvent) => {
      const key = navigation.currentEntry?.key
      // Next replaces the entry right after a return, before the old page is gone.
      if (event.navigationType === 'replace' || !key || key === pending) return
      positions.set(key, window.scrollY)
    }

    const restore = (event: NavigationCurrentEntryChangeEvent) => {
      if (event.navigationType === 'replace') return
      stop()
      const key = navigation.currentEntry?.key
      if (event.navigationType !== 'traverse' || !key) return
      const target = positions.get(key)
      const url = navigation.currentEntry?.url
      if (target === undefined || !url) return
      const { pathname: path, search: query } = new URL(url)
      const route = routeKey(path, query)
      pending = key
      const started = performance.now()
      const tick = () => {
        const tall = document.documentElement.scrollHeight - window.innerHeight >= target
        if (shown.current === route && tall) {
          window.scrollTo(0, target)
          pending = null
        } else if (performance.now() - started < WAIT_MS) {
          frame = requestAnimationFrame(tick)
        } else {
          pending = null
        }
      }
      frame = requestAnimationFrame(tick)
    }

    /** Anything you do to scroll yourself ends the wait. */
    const yours = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const

    navigation.addEventListener('navigate', save)
    navigation.addEventListener('currententrychange', restore)
    for (const type of yours) window.addEventListener(type, stop, { passive: true })
    return () => {
      stop()
      navigation.removeEventListener('navigate', save)
      navigation.removeEventListener('currententrychange', restore)
      for (const type of yours) window.removeEventListener(type, stop)
    }
  }, [])

  return null
}
