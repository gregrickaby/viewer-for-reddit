'use client'

import { inFullscreen } from '@/lib/browser/fullscreen'

/*
 * Shared bookkeeping for every video on the page:
 * - one lazily created observer for attaching players as they near the
 *   viewport, and one for visibility, instead of one per video;
 * - observe the wrapper, never the <video> (iOS WebKit stops reporting a
 *   playing, layer-promoted video);
 * - at most MAX_ATTACHED players hold a decoder; the least recently seen
 *   offscreen one that isn't playing goes back to its poster, and it loads again
 *   when it shows or when room is made near the viewport;
 * - silent loops have no playback worth keeping, so they also unload as soon
 *   as they leave the attach margin;
 * - starting an audible video pauses the other audible ones (GIF-style loops
 *   are silent and exempt).
 */

export const MAX_ATTACHED = 6
/** How far ahead of the viewport a player attaches. */
const ATTACH_MARGIN = '600px 0px'
/** How much of a player must show to count as visible. */
const VISIBLE_RATIO = 0.5

interface PlayerHandlers {
  /** Load the media (set `src`, start hls.js). */
  attach?: () => void
  /** Release the decoder and go back to the poster. */
  detach?: () => void
  /** Play or pause as the player enters or leaves view. */
  visibility?: (visible: boolean) => void
  /** Nothing of the player shows: it left the screen, or its box closed. */
  hidden?: () => void
  /** Playing now, so it is not unloaded to make room. */
  playing?: () => boolean
  /** Pause because another audible player started. Only audible players set this. */
  yieldAudio?: () => void
}

interface PlayerOptions {
  /** The media is already loading (server-rendered with a `src`). */
  attached?: boolean
  /** Unload whenever the player leaves the attach margin, not only to make room. */
  release?: boolean
}

type Entry = PlayerHandlers & {
  attached: boolean
  release: boolean
  visible: boolean
  /** Inside the attach margin at the last report. */
  near: boolean
  lastSeen: number
}

const entries = new Map<Element, Entry>()
let attachObserver: IntersectionObserver | null = null
let visibilityObserver: IntersectionObserver | null = null

function observers(): [IntersectionObserver, IntersectionObserver] {
  attachObserver ??= new IntersectionObserver(
    (changes) => {
      for (const change of changes) {
        const entry = entries.get(change.target)
        if (entry) entry.near = change.isIntersecting
        if (change.isIntersecting) attach(change.target)
        else releaseFar(change.target)
      }
    },
    { rootMargin: ATTACH_MARGIN },
  )
  visibilityObserver ??= new IntersectionObserver(
    (changes) => {
      for (const change of changes) {
        const entry = entries.get(change.target)
        if (!entry) continue
        const visible = change.intersectionRatio >= VISIBLE_RATIO
        // Rotating a fullscreen player fires this too; the change after exit corrects it.
        if (!visible && inFullscreen()) continue
        entry.visible = visible
        if (visible) {
          // One unloaded to make room never crosses the attach margin again, so load it here.
          attach(change.target)
          entry.lastSeen = performance.now()
        }
        entry.visibility?.(visible)
        if (change.intersectionRatio === 0) entry.hidden?.()
      }
    },
    { threshold: [0, VISIBLE_RATIO] },
  )
  return [attachObserver, visibilityObserver]
}

function attach(element: Element) {
  const entry = entries.get(element)
  if (!entry || entry.attached || !entry.attach) return
  const attached = [...entries.entries()].filter(([, other]) => other.attached)
  if (attached.length >= MAX_ATTACHED) {
    const offscreen = attached.filter(([, other]) => !other.visible && !other.playing?.())
    const [oldest] = offscreen.sort(([, a], [, b]) => a.lastSeen - b.lastSeen)
    if (!oldest) return // everything attached is in use; `retry` comes back to this one
    oldest[1].attached = false
    oldest[1].detach?.()
  }
  entry.attached = true
  entry.lastSeen = performance.now()
  entry.attach()
}

function releaseFar(element: Element) {
  const entry = entries.get(element)
  if (!entry?.attached || !entry.release) return
  entry.attached = false
  entry.detach?.()
  retry()
}

/** Loads the players waiting near the viewport, while there is room without unloading another. */
function retry() {
  let room = MAX_ATTACHED - [...entries.values()].filter((entry) => entry.attached).length
  for (const [element, entry] of entries) {
    if (room <= 0) return
    if (!entry.near || entry.attached || !entry.attach) continue
    attach(element)
    room -= 1
  }
}

/** Tracks a player's wrapper element. Returns the cleanup, which detaches it. */
export function registerPlayer(
  element: Element,
  handlers: PlayerHandlers,
  { attached = false, release = false }: PlayerOptions = {},
): () => void {
  const [attaching, visibility] = observers()
  entries.set(element, { ...handlers, attached, release, visible: false, near: false, lastSeen: 0 })
  attaching.observe(element)
  visibility.observe(element)

  return () => {
    const entry = entries.get(element)
    attaching.unobserve(element)
    visibility.unobserve(element)
    entries.delete(element)
    if (entry?.attached) entry.detach?.()
    if (entries.size === 0) {
      attachObserver?.disconnect()
      visibilityObserver?.disconnect()
      attachObserver = visibilityObserver = null
    } else if (entry?.attached) {
      retry()
    }
  }
}

/** An audible player started: every other audible player pauses. */
export function claimAudio(element: Element) {
  for (const [other, entry] of entries) if (other !== element) entry.yieldAudio?.()
}
