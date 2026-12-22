'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, type RefObject } from 'react'

import { isFullname } from '@/lib/url-state'

const KEY = 'feed-spot'
/** A spot older than this is dropped: a busy feed has moved on by then. */
export const MAX_AGE_MS = 30 * 60 * 1000
const SAVE_MS = 500
/** How long to wait for the restored page, which costs one Reddit call. */
const WAIT_MS = 8000

/**
 * Where the reader was: the feed URL, the post at the top of the screen, and the
 * cursor just before it, so that `?after=` page starts with the post.
 */
interface Spot {
  path: string
  after: string
  count: number
  post: string
  at: number
}

/** Whether what storage holds is a spot: anything can be there. */
function isSpot(value: unknown): value is Spot {
  if (typeof value !== 'object' || value === null) return false
  const { path, after, count, post, at } = value as Record<string, unknown>
  return (
    typeof path === 'string' &&
    isFullname(after) &&
    isFullname(post) &&
    typeof count === 'number' &&
    Number.isInteger(count) &&
    count >= 0 &&
    count <= 10_000 &&
    Number.isFinite(at)
  )
}

/** Full loads of a page. A prerender (Chromium reports `prerender`) isn't one yet. */
const LOAD_TYPES: readonly string[] = ['navigate', 'reload', 'back_forward']

/** Set on the first check, so a feed shown again later in the same document never restores. */
let checked = false

function readSpot(path: string, now: number): Spot | null {
  try {
    const spot: unknown = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null')
    if (!isSpot(spot)) return null
    return spot.path === path && now - spot.at <= MAX_AGE_MS ? spot : null
  } catch {
    // A private window can throw on any storage access.
    return null
  }
}

function writeSpot(spot: Spot | null) {
  try {
    if (spot) window.sessionStorage.setItem(KEY, JSON.stringify(spot))
    else window.sessionStorage.removeItem(KEY)
  } catch {
    // Storage full or blocked: the feed works as before.
  }
}

function currentPath() {
  return window.location.pathname + window.location.search
}

/**
 * True when this document is a full load of the URL still on screen. iOS Safari
 * reports a page that died on screen and came back as `navigate`, not `reload`, so
 * every full load counts. Links inside the app are client
 * navigations and never load a document, so they don't restore.
 */
function isDocumentLoad() {
  const entry = performance.getEntriesByType('navigation')[0] as
    | PerformanceNavigationTiming
    | undefined
  if (!entry || !LOAD_TYPES.includes(entry.type)) return false
  const loaded = new URL(entry.name)
  return loaded.pathname + loaded.search === currentPath()
}

/** Where the header ends on screen: 0 once it has scrolled away, as it does on a phone. */
function headerBottom() {
  return Math.max(0, document.querySelector('header')?.getBoundingClientRect().bottom ?? 0)
}

/** A post showing less than this under the header is hardly on screen, so the next one is the spot. */
const SLIVER = 8

/**
 * The first appended post whose box ends more than `SLIVER` below the header, so a post under or
 * beside the header counts and a gap between cards doesn't. A post with no layout box counts as
 * above the screen: hidden posts are whole earlier pages, which come first. Posts run top to
 * bottom, so a binary search reads a few boxes, not every card, on each scroll.
 */
function topPost(list: HTMLElement, header: number): HTMLElement | null {
  const posts = list.children
  let low = 0
  let high = posts.length
  while (low < high) {
    const middle = (low + high) >> 1
    const post = posts[middle]!
    const shown = post.getClientRects().length > 0
    if (shown && post.getBoundingClientRect().bottom > header + SLIVER) high = middle
    else low = middle + 1
  }
  const post = posts[low]
  return post instanceof HTMLElement && post.dataset.fullname ? post : null
}

/** Whether something other than the feed, such as an open menu, is over the posts. */
function covered(list: HTMLElement, line: number) {
  const hit = document.elementFromPoint(window.innerWidth / 2, line)
  return hit !== null && !list.contains(hit)
}

/**
 * Once the restored page `href` is on screen, scrolls to `post`, or to the top if
 * a busy listing has dropped it. Posts on hidden earlier pages don't count. If the
 * page comes back empty (Reddit can return nothing for a cursor that left the
 * listing), calls `empty`.
 */
function scrollWhenShown(href: string, post: string, done: () => void, empty: () => void) {
  const started = performance.now()
  let frame = 0
  const yours = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const
  const stop = () => {
    cancelAnimationFrame(frame)
    for (const type of yours) window.removeEventListener(type, stop)
    done()
  }
  const visible = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].filter((item) => item.checkVisibility())
  const tick = () => {
    const shown = currentPath() === href
    const posts = shown ? visible('li[data-fullname]') : []
    const target = posts.find((item) => item.dataset.fullname === post)
    if (target) {
      target.scrollIntoView({ block: 'start', behavior: 'instant' })
      stop()
    } else if (posts.length > 0) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      stop()
    } else if (shown && visible('[data-feed-empty]').length > 0) {
      stop()
      empty()
    } else if (performance.now() - started < WAIT_MS) {
      frame = requestAnimationFrame(tick)
    } else {
      stop()
    }
  }
  for (const type of yours) window.addEventListener(type, stop, { passive: true })
  frame = requestAnimationFrame(tick)
}

interface Options {
  /** The appended list, where saved posts come from. */
  list: RefObject<HTMLElement | null>
  /** False for lists that aren't post feeds. */
  enabled: boolean
  /** The cursor and count of the first appended page. */
  after: string
  count: number
  /** The feed's own `?after=` URL. */
  href: (after: string, count: number) => string
}

/**
 * Brings the reader back to the post they were on when the browser reloads the
 * feed, for example after iOS drops the tab from memory. While they scroll the
 * appended pages it saves the post at the top of the screen to `sessionStorage`.
 * When the browser loads the same feed URL again within `MAX_AGE_MS` (a reload,
 * or iOS bringing back a page it killed), it replaces the route with the `?after=`
 * page that starts at that post, then scrolls to it.
 *
 * Returns a ref that is true while this feed waits to be replaced. The browser
 * puts a reload back at its old offset, near the end of the first page, and the
 * feed shouldn't spend a Reddit call on a page about to go.
 */
export function useFeedSpot({ list, enabled, after, count, href }: Options) {
  const router = useRouter()
  const restoring = useRef(false)

  useEffect(() => {
    if (checked) return
    checked = true
    if (!enabled || !isDocumentLoad()) return
    const spot = readSpot(currentPath(), Date.now())
    if (!spot) return
    const target = href(spot.after, spot.count)
    restoring.current = true
    router.replace(target as Route, { scroll: false })
    scrollWhenShown(
      target,
      spot.post,
      () => {
        restoring.current = false
      },
      () => router.replace(spot.path as Route),
    )
  }, [enabled, href, router])

  useEffect(() => {
    if (!enabled) return
    let timer: ReturnType<typeof setTimeout> | undefined

    const save = () => {
      timer = undefined
      const items = list.current
      // Nothing appended yet: the reader is on the first page.
      if (!items) return writeSpot(null)
      const header = headerBottom()
      // Above the appended pages the first page is the spot. Any other miss, such as an
      // open menu over the posts, keeps the last spot.
      if (items.getBoundingClientRect().top > header) return writeSpot(null)
      const post = covered(items, header + 8) ? null : topPost(items, header)
      if (!post) return
      const index = [...items.children].indexOf(post)
      const before =
        index === 0 ? after : (post.previousElementSibling as HTMLElement).dataset.fullname
      writeSpot({
        path: currentPath(),
        after: before!,
        count: count + index,
        post: post.dataset.fullname!,
        at: Date.now(),
      })
    }
    const onScroll = () => {
      timer ??= setTimeout(save, SAVE_MS)
    }
    // iOS can drop a hidden tab without another event, so save before it goes.
    const onHide = () => {
      if (document.visibilityState === 'hidden') save()
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('visibilitychange', onHide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [enabled, list, after, count])

  return restoring
}
