'use client'

/* oxlint-disable nextjs/no-img-element -- Reddit serves the GIF and its still from its own host */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { useReducedMotion } from '@/lib/browser/use-reduced-motion'

import styles from './gif-media.module.css'

interface GifMediaBase {
  /** What the GIF shows, for screen readers. */
  alt: string
  /** Height of the clip or image, for the box's shape. */
  height: number
  /**
   * A still frame. It shows before the GIF loads, under reduced motion, while stopped, and after
   * the clip is released. Without one, a stopped image GIF is a black box. It must already be a
   * safe media address. A clip's still is a lazy picture behind the video, not the video's
   * `poster`, so a hidden GIF, such as one behind a cover, requests nothing.
   */
  poster?: string | null
  /** Width of the clip or image, for the box's shape. */
  width: number
  /**
   * The GIF sits behind a cover. Without JavaScript the `<noscript>` copy then waits: its clip
   * has no autoplay and no poster, loads nothing (`preload="none"`) and shows controls, and its
   * picture is lazy.
   */
  covered?: boolean
}

/** A GIF is either a clip or an animated image file, never neither. */
type GifMediaProps = GifMediaBase &
  (
    | {
        /** The GIF as a clip, such as an MP4 or WebM, which loops without sound. Already a safe media address. */
        clip: string
        image?: never
      }
    | {
        clip?: never
        /** The GIF as an animated image file, for a post that has no clip. Already a safe media address. */
        image: string
      }
  )

/** The share of the box that must show before the GIF moves. */
const VISIBLE_RATIO = 0.5
/** How far ahead of the screen the GIF starts to load. */
const LOAD_MARGIN = '600px 0px'
/** How far from the screen (two screens) the GIF lets go of its file. */
const RELEASE_MARGIN = '200% 0px'

/** The name of the control, which says what a press does. */
export function getToggleLabel(playing: boolean) {
  return playing ? 'Pause GIF' : 'Play GIF'
}

/**
 * A GIF post's media: a muted, looping clip (or an animated image) in a black box, contained,
 * with no control bar. The "GIF" label in the bottom right corner is the one control: a press
 * stops the clip, and while stopped a small play triangle sits before the word (WCAG 2.2.2).
 *
 * It loads when within 600px of the screen, moves only while at least half visible, and lets go
 * of its file two screens away, keeping the poster and the box size. Under reduced motion it
 * stays on its poster until pressed. Without JavaScript the clip plays from a `<noscript>` copy.
 *
 * The control takes clicks (`pointer-events: auto`); everything else in the box leaves them to
 * whatever is beneath it, such as a card's link.
 */
export function GifMedia({
  alt,
  clip,
  covered = false,
  height,
  image,
  poster = null,
  width,
}: GifMediaProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const reduced = useReducedMotion()
  const [near, setNear] = useState(false)
  const [visible, setVisible] = useState(false)
  // True once the browser stopped a clip we wanted to play (a refused play(), Low Power Mode), so the label reads "Play".
  const [halted, setHalted] = useState(false)
  // Null follows the reader's motion setting; a press overrides it.
  const [choice, setChoice] = useState<boolean | null>(null)
  const [seenReduced, setSeenReduced] = useState(reduced)
  if (seenReduced !== reduced) {
    setSeenReduced(reduced)
    setChoice(null)
  }
  // True from the clip's first `playing` event until it is released. Before that the video draws
  // nothing and the still shows, so a first frame painted early, or one shaped unlike the still,
  // never covers it.
  const [live, setLive] = useState(false)
  if (live && !near) setLive(false)
  const wanted = choice ?? !reduced
  const playing = wanted && visible && near
  // The server and the first client render can't know whether the clip will play, so they read "Play"; the control reads "Pause" once the page has hydrated and the clip is wanted.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  const showsPause = hydrated && wanted && !halted

  useEffect(() => {
    const element = boxRef.current
    const video = videoRef.current
    if (!element) return
    const nearObserver = new IntersectionObserver(
      (changes) => {
        for (const change of changes) if (change.isIntersecting) setNear(true)
      },
      { rootMargin: LOAD_MARGIN },
    )
    const farObserver = new IntersectionObserver(
      (changes) => {
        for (const change of changes) if (!change.isIntersecting) setNear(false)
      },
      { rootMargin: RELEASE_MARGIN },
    )
    const visibleObserver = new IntersectionObserver(
      (changes) => {
        for (const change of changes) setVisible(change.intersectionRatio >= VISIBLE_RATIO)
      },
      { threshold: [0, VISIBLE_RATIO] },
    )
    nearObserver.observe(element)
    farObserver.observe(element)
    visibleObserver.observe(element)
    return () => {
      nearObserver.disconnect()
      farObserver.disconnect()
      visibleObserver.disconnect()
      // Leaving the page (unmount, or Activity hiding it) lets go of the file like going far away.
      if (video?.hasAttribute('src')) {
        video.pause()
        video.removeAttribute('src')
        video.load()
      }
      setNear(false)
      setVisible(false)
      setHalted(false)
    }
  }, [])

  // The file loads near the screen and goes again far from it. The poster and the box stay.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !clip) return
    if (near) {
      if (video.getAttribute('src') !== clip) video.src = clip
    } else if (video.hasAttribute('src')) {
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [clip, near])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (playing) {
      void video.play().catch(refused)
    } else {
      video.pause()
    }
    return () => video.pause()
  }, [playing])

  /** A play() cut short by a pause or a move away (AbortError) isn't a refusal; anything else is. */
  function refused(error: unknown) {
    if ((error as { name?: string } | null)?.name !== 'AbortError') setHalted(true)
  }

  function press() {
    const video = videoRef.current
    if (showsPause) {
      setChoice(false)
      video?.pause()
      return
    }
    setChoice(true)
    setHalted(false)
    // Out of view it starts once it is visible, so it never plays where nobody looks.
    if (!video || !clip || !visible) return
    if (video.getAttribute('src') !== clip) video.src = clip
    // Called in the press itself, so a browser that wants a gesture (iOS Low Power Mode) allows it.
    void video.play().catch(refused)
  }

  // A moving image only needs its file while the GIF is wanted and near; otherwise its still.
  const imageSrc = wanted && near ? image : (poster ?? undefined)

  return (
    <div
      className={styles.box}
      data-live={live ? '' : undefined}
      ref={boxRef}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {clip && poster ? (
        <img
          alt=""
          aria-hidden="true"
          className={styles.still}
          decoding="async"
          loading="lazy"
          src={poster}
        />
      ) : null}
      {clip ? (
        <video
          aria-label={alt}
          className={`${styles.media} ${styles.clip} ${styles.scripted}`}
          height={height}
          loop
          muted
          onEmptied={() => setLive(false)}
          onPause={() => {
            // A pause we didn't ask for while it should play: the browser stopped it.
            if (playing) setHalted(true)
          }}
          onPlay={() => setHalted(false)}
          onPlaying={() => setLive(true)}
          playsInline
          preload="metadata"
          ref={videoRef}
          width={width}
        />
      ) : (
        <img
          alt={alt}
          className={`${styles.media} ${styles.scripted}`}
          decoding="async"
          height={height}
          loading="lazy"
          src={imageSrc}
          width={width}
        />
      )}
      <button
        aria-label={getToggleLabel(showsPause)}
        className={`${styles.label} ${styles.scripted}`}
        onClick={press}
        type="button"
      >
        {showsPause ? null : (
          <svg
            aria-hidden="true"
            className={styles.triangle}
            height="10"
            viewBox="0 0 8 10"
            width="8"
          >
            <path d="M0 0l8 5-8 5z" fill="currentColor" />
          </svg>
        )}
        GIF
      </button>
      <noscript>
        {clip ? (
          <video
            aria-label={alt}
            autoPlay={!covered}
            className={styles.media}
            controls={covered}
            loop
            muted
            playsInline
            poster={covered ? undefined : (poster ?? undefined)}
            preload={covered ? 'none' : undefined}
            src={clip}
          />
        ) : (
          <img
            alt={alt}
            className={styles.media}
            loading={covered ? 'lazy' : undefined}
            src={image}
          />
        )}
        <span aria-hidden="true" className={styles.staticLabel}>
          GIF
        </span>
      </noscript>
    </div>
  )
}
