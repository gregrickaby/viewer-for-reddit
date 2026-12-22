'use client'

import { useEffect, useRef } from 'react'

import { useReducedMotion } from '@/lib/browser/use-reduced-motion'

import { registerPlayer } from './player-registry'

/** Each inline loop's server-rendered source, kept while it is unloaded. */
const sources = new WeakMap<HTMLVideoElement, string>()

/**
 * Pins a loop's box to its attributes' size, else the video's own size, once known. Unloaded, a video falls back
 * to its attributes or 300×150, and a box that changes size above the viewport makes
 * Safari, which has no scroll anchoring, jump the page.
 */
function pinSize(video: HTMLVideoElement): boolean {
  if (!video.videoWidth || !video.videoHeight) return false
  // The server fits a comment's loop to its caps and writes that size as attributes, which a
  // tall loop's own size would otherwise stretch past.
  const width = Number(video.getAttribute('width'))
  const height = Number(video.getAttribute('height'))
  const fitted = width > 0 && height > 0
  video.style.inlineSize = `${fitted ? width : video.videoWidth}px`
  video.style.aspectRatio = fitted
    ? `${width} / ${height}`
    : `${video.videoWidth} / ${video.videoHeight}`
  return true
}

/**
 * Inline GIF loops in Reddit HTML are plain `<video autoplay>` markup, so they
 * animate without JavaScript. Once hydrated, this hands the loops in the block
 * just before it to the player registry: each plays while
 * visible and unloads once it is far away, so a thread full of GIFs doesn't hold
 * a decoder for every one. A loop unloads only once its size is pinned, so its box
 * never changes. Each has controls, so a reader can pause it, and a pause holds
 * until they press play. Under reduced motion they wait for that press. Renders
 * an empty, hidden marker: give it a new `key` when the block's HTML changes.
 */
export function InlineLoopMotion() {
  const markerRef = useRef<HTMLSpanElement>(null)
  const reduced = useReducedMotion()

  useEffect(() => {
    const block = markerRef.current?.previousElementSibling
    if (!block) return
    const cleanups = [...block.querySelectorAll('video')].map((video) => {
      const loaded = video.getAttribute('src')
      if (loaded && !sources.has(video)) sources.set(video, loaded)
      const src = sources.get(video)
      if (!pinSize(video)) {
        video.addEventListener('loadedmetadata', () => pinSize(video), { once: true })
      }
      video.controls = true
      if (reduced) {
        // Pausing also stops `autoplay` from starting it once it has loaded.
        video.autoplay = false
        video.pause()
      }
      let shown = false
      let held = false
      const paused = () => {
        // A pause while it shows, on a page in front, is the reader's own.
        if (shown && document.visibilityState === 'visible') held = true
      }
      const played = () => {
        held = false
      }
      video.addEventListener('pause', paused)
      video.addEventListener('play', played)
      const release = registerPlayer(
        video.parentElement ?? video,
        {
          attach: () => {
            if (src && video.getAttribute('src') !== src) video.src = src
          },
          detach: () => {
            if (!video.style.aspectRatio) return
            video.pause()
            video.removeAttribute('src')
            video.load()
          },
          visibility: (visible) => {
            shown = visible
            if (!visible) video.pause()
            else if (!reduced && !held) void video.play().catch(() => {})
          },
        },
        { attached: loaded !== null, release: true },
      )
      return () => {
        video.removeEventListener('pause', paused)
        video.removeEventListener('play', played)
        release()
      }
    })
    return () => {
      for (const cleanup of cleanups) cleanup()
    }
  }, [reduced])

  return <span hidden ref={markerRef} />
}
