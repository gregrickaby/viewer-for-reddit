'use client'

/* oxlint-disable nextjs/no-img-element -- the cover is Reddit's own resized preview */
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'

import playButton from '@/components/design/media/play-button.module.css'
import { Icon } from '@/components/design/ui/icon'
import { inFullscreen } from '@/lib/browser/fullscreen'

import styles from './embed-preview.module.css'

/** The iframe a click swaps in. The parent decides every value; nothing here loads it early. The frame always sends `strict-origin-when-cross-origin`. */
export interface EmbedPlayer {
  /** The `allow` list for the frame, such as `autoplay; picture-in-picture`. */
  allow: string
  /** The `sandbox` tokens for the frame, space separated. */
  sandbox: string
  /** The address of the player page. It must already be validated: this component does not check it. */
  src: string
  /** The frame's accessible name. */
  title: string
}

interface EmbedPreviewProps {
  /**
   * The play control drawn over the box. `play` is the white play triangle the Video preview
   * shows, and the default. `youtube` is the 68 x 48 badge YouTube draws, gray at rest and red on
   * hover; only YouTube's own embed uses it.
   */
  badge?: 'play' | 'youtube'
  /** Width over height of the box. 16 / 9 for YouTube; a portrait clip passes a number below 1. */
  aspectRatio?: number
  /** Reddit's preview picture, shown as a cover. Null leaves the black box with only the badge. It must already be validated. */
  cover: string | null
  /**
   * The fixed height in px of an audio player, in place of `aspectRatio`. The link is then named
   * "Play audio: <title>".
   */
  height?: number
  /** The original page, which opens on a modifier click, a middle click or without JavaScript. It must already be validated. */
  href: string
  /** The post's title, used in the accessible name "Play video: <title>". */
  label: string
  /** The player a plain click loads in place of the preview. */
  player: EmbedPlayer
}

/** The share of the box that must show, as the other players use it, to count as seen. */
const SEEN_RATIO = 0.5

/**
 * A click-to-load embed preview: a black box with Reddit's picture and a play control: the
 * play button of the Video preview (a white triangle with a shadow), or YouTube's 68 x 48 badge when `badge` is `youtube`. It is a link to the original page, so it works without JavaScript and opens
 * as usual on a modifier click. A plain click swaps in the player and moves focus into it.
 * Scrolling the player out of view (or below half visible once it was seen) drops back to the
 * preview, which unloads it and stops its sound, except while it is fullscreen. Focus that was in
 * the dropped player goes to the link. A player in a picture-in-picture window can't be seen from
 * here, so it closes with the unload.
 */
export function EmbedPreview({
  aspectRatio = 16 / 9,
  badge = 'play',
  cover,
  height,
  href,
  label,
  player,
}: EmbedPreviewProps) {
  const youtube = badge === 'youtube'
  const [active, setActive] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const linkRef = useRef<HTMLAnchorElement>(null)
  const restoreFocus = useRef(false)
  const fixed = height !== undefined
  const boxClass = fixed ? `${styles.box} ${styles.fixed}` : styles.box
  const box = fixed ? { height } : { aspectRatio: String(aspectRatio) }

  // Keyboard users land in the player they asked for, and come back to the link if it is dropped.
  useEffect(() => {
    if (active) {
      frameRef.current?.focus()
    } else if (restoreFocus.current) {
      restoreFocus.current = false
      linkRef.current?.focus({ preventScroll: true })
    }
  }, [active])

  // A cross-origin player can't be paused, so leaving the view unloads it: when it stops
  // intersecting at all, or when it drops below half visible after it was seen. A tall embed
  // that never reaches half visible stays while any of it shows.
  useEffect(() => {
    const element = boxRef.current
    if (!active || !element) return
    let seen = false
    const observer = new IntersectionObserver(
      (changes) => {
        for (const change of changes) {
          if (change.intersectionRatio >= SEEN_RATIO) seen = true
          // Fullscreen hides the page, so every player reads as scrolled away.
          if (inFullscreen()) continue
          if (!change.isIntersecting || (seen && change.intersectionRatio < SEEN_RATIO)) {
            restoreFocus.current = frameRef.current === document.activeElement
            setActive(false)
          }
        }
      },
      { threshold: [0, SEEN_RATIO] },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [active])

  // Activity hides a page you leave with display: none, and a hidden iframe keeps playing.
  useLayoutEffect(() => () => setActive(false), [])

  function activate(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0)
      return
    event.preventDefault()
    setActive(true)
  }

  if (active) {
    return (
      <div className={boxClass} ref={boxRef} style={box}>
        <iframe
          allow={player.allow}
          allowFullScreen
          className={styles.frame}
          ref={frameRef}
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox={player.sandbox}
          src={player.src}
          title={player.title}
        />
      </div>
    )
  }

  return (
    <div className={boxClass} style={box}>
      {cover ? (
        <img alt="" className={styles.cover} decoding="async" loading="lazy" src={cover} />
      ) : null}
      <a
        aria-label={`Play ${fixed ? 'audio' : 'video'}: ${label}`}
        className={youtube ? styles.link : `${playButton.root} ${styles.playLink}`}
        href={href}
        onClick={activate}
        ref={linkRef}
        rel="noopener noreferrer nofollow ugc"
        target="_blank"
      >
        {youtube ? (
          <svg
            aria-hidden="true"
            className={styles.badge}
            height="48"
            viewBox="0 0 68 48"
            width="68"
          >
            <path
              className={styles.badgeBody}
              d="M66.52 7.74c-.78-2.93-2.49-5.41-5.42-6.19C55.79.13 34 0 34 0S12.21.13 6.9 1.55c-2.93.78-4.63 3.26-5.42 6.19C.06 13.05 0 24 0 24s.06 10.95 1.48 16.26c.78 2.93 2.49 5.41 5.42 6.19C12.21 47.87 34 48 34 48s21.79-.13 27.1-1.55c2.93-.78 4.64-3.26 5.42-6.19C67.94 34.95 68 24 68 24s-.06-10.95-1.48-16.26z"
            />
            <path d="M45 24 27 14v20" fill="#fff" />
          </svg>
        ) : (
          <Icon name="play-filled" size={32} />
        )}
      </a>
    </div>
  )
}
