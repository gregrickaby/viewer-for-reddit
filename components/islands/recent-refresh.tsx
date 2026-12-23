'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { loadRecentPosts } from '@/app/actions/recent-box'
import { recentCookie, rememberedIds } from '@/lib/recent-posts'

/** Frames the feed is on screen before the box changes, so its scroll has been put back. */
const SETTLE_FRAMES = 2
const WAIT_MS = 2000
/** As long as the browser keeps a visited page (`staleTimes` in next.config.ts). */
const KEPT_MS = 30 * 60_000

interface Box {
  ids: string
  box: ReactNode
}

interface Kept {
  drawn?: Box
  asked?: { ids: string; answer: Promise<Box | null> }
}

/*
 * What was fetched over each server render, by its stamp (the render's time), for when its Home is
 * drawn again: the newest box, and the request still on its way. A request that fails, or finds no
 * box while posts are remembered (Reddit's budget is low, or every one of them was removed), keeps
 * nothing, so it is asked for again.
 */
const kept = new Map<number, Kept>()

/** Empties what is kept, for tests that reuse a stamp. */
export function forgetRecentBox() {
  kept.clear()
}

/** The box for `ids`: the kept one, the one on its way, or a new one from the server. */
function boxFor(stamp: number, ids: string): Promise<Box | null> {
  let entry = kept.get(stamp)
  if (!entry) {
    for (const other of kept.keys()) if (stamp - other > KEPT_MS) kept.delete(other)
    entry = {}
    kept.set(stamp, entry)
  }
  if (entry.asked?.ids === ids) return entry.asked.answer
  if (entry.drawn?.ids === ids) {
    // An answer still on its way is for other ids, and now out of date.
    entry.asked = undefined
    return Promise.resolve(entry.drawn)
  }
  const answer = ids
    ? loadRecentPosts().then(
        (result) => (result.ok ? { ids, box: result.data } : null),
        // A dropped connection leaves what was there.
        () => null,
      )
    : Promise.resolve({ ids, box: null })
  const asked = { ids, answer }
  entry.asked = asked
  answer.then((box) => {
    if (entry.asked !== asked) return
    entry.asked = undefined
    if (box && (box.box || !ids)) entry.drawn = box
  })
  return answer
}

interface Anchor {
  post: Element
  top: number
}

/** The feed post being read: the first that starts on screen, else the one across the top. */
function readingAnchor(marker: Element | null): Anchor | null {
  const feed = marker?.closest('[data-page-columns]')?.firstElementChild
  if (!feed || window.scrollY === 0) return null
  const posts = [...feed.querySelectorAll('article')].filter((el) => el.getClientRects().length)
  const post =
    posts.find((el) => el.getBoundingClientRect().top >= 0) ??
    posts.find((el) => el.getBoundingClientRect().bottom > 0)
  return post ? { post, top: post.getBoundingClientRect().top } : null
}

/**
 * Runs once Home is on screen again. A quick answer can arrive while Back is still drawing the
 * page, before the scroll position returns, and nothing could hold the post in place then.
 */
function onceSettled(marker: Element | null, run: () => void) {
  const started = performance.now()
  let frames = 0
  const tick = () => {
    const feed = marker?.closest('[data-page-columns]')?.firstElementChild
    frames = feed?.checkVisibility?.() === false ? 0 : frames + 1
    if (frames > SETTLE_FRAMES || performance.now() - started > WAIT_MS) run()
    else requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}

/**
 * Keeps Home's recent posts box true without reloading the feed. Home stays rendered while a
 * post is open, and Back shows it as it was, so on the way back this compares the cookie with
 * what the box was drawn from and asks the server for a new box only when they differ. A fetched
 * box is kept, so a Home drawn again shows it without asking.
 * A box appearing or leaving changes the feed's width, so the post being read is held in place.
 */
export function RecentRefresh({
  children,
  seen,
  stamp,
}: {
  /** The box as the page rendered it. */
  children: ReactNode
  /** The post ids that render drew. */
  seen: string
  /** Differs for each server render, whose box then replaces a fetched one. */
  stamp: number
}) {
  const pathname = usePathname()
  const marker = useRef<HTMLSpanElement>(null)
  const [fetched, setFetched] = useState<(Box & { stamp: number }) | null>(() => {
    const drawn = kept.get(stamp)?.drawn
    return drawn ? { stamp, ...drawn } : null
  })
  /** The ids last drawn or asked for, so one change asks once, whether or not it works. */
  const known = useRef({ stamp, ids: fetched?.ids ?? seen })
  const turn = useRef(0)
  const anchor = useRef<Anchor | null>(null)
  /** The box focus is in, if any. */
  const held = useRef<Element | null>(null)

  useEffect(() => {
    if (known.current.stamp !== stamp) known.current = { stamp, ids: seen }
    // A post over Home has its own path: wait until the reader is back.
    if (pathname !== '/home') return

    function show(box: Box, asked: number) {
      onceSettled(marker.current, () => {
        if (asked !== turn.current) return
        anchor.current = readingAnchor(marker.current)
        setFetched({ stamp, ...box })
      })
    }

    function check() {
      const ids = rememberedIds(recentCookie(document.cookie))
      if (ids === known.current.ids) return
      known.current = { stamp, ids }
      const asked = ++turn.current
      boxFor(stamp, ids).then((box) => {
        if (box) show(box, asked)
      })
    }

    // The browser can bring the whole page back without rendering it again.
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) check()
    }

    check()
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [pathname, seen, stamp])

  useLayoutEffect(() => {
    const reading = anchor.current
    anchor.current = null
    if (!reading) return
    const moved = reading.post.getBoundingClientRect().top - reading.top
    if (moved) window.scrollBy({ top: moved, behavior: 'instant' })
  }, [fetched])

  useEffect(() => {
    function note() {
      held.current = document.activeElement?.closest('[data-recent-posts]') ?? null
    }
    document.addEventListener('focusin', note)
    return () => document.removeEventListener('focusin', note)
  }, [])

  // Clear takes the box away with the focused button in it. Focus goes to the feed, not the body.
  useLayoutEffect(() => {
    const box = held.current
    if (!box || box.isConnected) return
    held.current = null
    if (document.activeElement !== document.body) return
    const feed = marker.current?.closest('[data-page-columns]')?.firstElementChild
    const target = feed?.querySelector('h1') ?? feed
    if (!(target instanceof HTMLElement)) return
    target.tabIndex = -1
    target.focus({ preventScroll: true })
  })

  return (
    <>
      <span hidden ref={marker} />
      {fetched?.stamp === stamp ? fetched.box : children}
    </>
  )
}
