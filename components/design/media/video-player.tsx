'use client'

import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'

import { lazyPart, useLazyPart } from '@/components/design/media/lazy-part'
import { RESTORED_VOLUME, startingVolumes } from '@/components/design/media/restored-volume'
import type { PlayerHandlers } from '@/components/design/media/video-chrome'
import { Icon } from '@/components/design/ui/icon'

import playButton from './play-button.module.css'
import styles from './video-player.module.css'

const chrome = lazyPart(
  async () => (await import('@/components/design/media/video-chrome')).VideoChrome,
)

/** Loads the controls and all they need, which no page does until it draws a video. */
export const loadVideoControls = chrome.load

interface VideoPlayerProps {
  /** `<source>` elements, when the video has no single `src`. */
  children?: ReactNode
  /** Starts silent, for a story that plays without a click. */
  initialMuted?: boolean
  /** Starts over at the end, as a story's short clip does. */
  loop?: boolean
  /** Names the player for a screen reader, such as the post's title. */
  label: string
  /** The video has no sound: a "No audio" note sits in its top right corner. */
  noAudio?: boolean
  /** A player with the browser's own controls, which covers this one when JavaScript is off. */
  noScript?: ReactNode
  /** Called when the viewer moves the clip with a key or the slider, at this time in seconds. */
  onMove?: (seconds: number) => void
  /** Called with a quality label such as `720p`, or `null` for Auto, when someone chooses one. */
  onQualityChange?: (quality: string | null) => void
  /**
   * The owner loads and reloads the source itself, as an island does with hls.js. The player
   * then never calls `load()` or retries a failed load, and leaves the element's errors to the
   * owner. Turn it off to hand a source that failed back to the player's own recovery.
   */
  ownsReload?: boolean
  /** The picture shown before the first play. */
  poster?: string
  /** The quality labels the stream offers. Without them, or on a phone, the menu has no quality row. */
  qualities?: readonly string[]
  /** The quality in use: a label from `qualities`, or `null` for Auto. */
  quality?: string | null
  /** The owner has nothing to play: the error message shows, as for a lost connection. */
  unavailable?: boolean
  /** Set by an owner that can fetch a lost stream again: the error message gets "Try again". */
  onRetry?: () => void
  /** What the browser fetches before play, as on a `video` element. */
  preload?: 'none' | 'metadata' | 'auto'
  /** The video's address. Leave it out when an owner loads the source through `videoRef`. */
  src?: string
  /** The `<video>` element, for an island that loads its own source or plays and pauses it. */
  videoRef?: Ref<HTMLVideoElement>
}

/**
 * A video with its own controls. This half is the box, the `<video>`, the poster and a Play
 * button, so the element is there from the start and never remounts. The rest (`VideoChrome`)
 * loads after it. It fills its parent, so the parent sets the shape.
 *
 * @summary a video that draws its own controls over the picture
 */
export function VideoPlayer({
  children,
  initialMuted = false,
  label,
  loop,
  noAudio,
  noScript,
  onMove,
  onQualityChange,
  onRetry,
  ownsReload = false,
  poster,
  preload = 'metadata',
  qualities,
  quality = null,
  src,
  unavailable,
  videoRef,
}: VideoPlayerProps) {
  const root = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  useImperativeHandle(videoRef, () => video.current as HTMLVideoElement, [])
  const handlers = useRef<PlayerHandlers>(null)
  const handoff = useRef(false)
  const [playing, setPlaying] = useState(false)
  const [begun, setBegun] = useState(false)
  const [Chrome, failed] = useLazyPart(chrome, video)

  // The starting sound, set once and before the reader can touch it. Nothing sets it again, so
  // what the reader chooses stays, however late the controls load.
  const soundStarted = useRef(false)
  useLayoutEffect(() => {
    const element = video.current
    if (!element || soundStarted.current) return
    soundStarted.current = true
    element.volume = RESTORED_VOLUME
    startingVolumes.set(element, element.volume)
    element.muted = initialMuted
  }, [initialMuted])

  // Cache Components hides a page the reader leaves. Without the loaded half, pause from here.
  useLayoutEffect(() => {
    const element = video.current
    return () => {
      // Read now: it says whether the loaded half is here to pause.
      // oxlint-disable-next-line react-hooks/exhaustive-deps
      if (!handlers.current) element?.pause()
    }
  }, [])

  function toggle() {
    const element = video.current
    if (!element) return
    if (element.paused) Promise.resolve(element.play()).catch(() => {})
    else element.pause()
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- these listeners only restart the idle timer; every control inside is a real button or slider
    <div
      aria-label={label}
      className={styles.root}
      onClickCapture={(event) => handlers.current?.root.onClickCapture?.(event)}
      onFocus={(event) => handlers.current?.root.onFocus?.(event)}
      onKeyDown={(event) => handlers.current?.root.onKeyDown?.(event)}
      onPointerCancel={(event) => handlers.current?.root.onPointerCancel?.(event)}
      onPointerDown={(event) => handlers.current?.root.onPointerDown?.(event)}
      onPointerEnter={(event) => handlers.current?.root.onPointerEnter?.(event)}
      onPointerLeave={(event) => handlers.current?.root.onPointerLeave?.(event)}
      onPointerMove={(event) => handlers.current?.root.onPointerMove?.(event)}
      ref={root}
      role="group"
      tabIndex={-1}
    >
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- Reddit gives its videos no captions file */}
      <video
        className={styles.video}
        // The browser's own, so seek, sound and fullscreen are there if ours couldn't load.
        controls={failed && !Chrome}
        loop={loop}
        onCanPlay={(event) => handlers.current?.video.onCanPlay?.(event)}
        onClick={(event) => {
          if (handlers.current) handlers.current.video.onClick?.(event)
          else if (!failed) toggle()
        }}
        onDoubleClick={(event) => handlers.current?.video.onDoubleClick?.(event)}
        onDurationChange={(event) => handlers.current?.video.onDurationChange?.(event)}
        onEmptied={(event) => {
          setPlaying(false)
          handlers.current?.video.onEmptied?.(event)
        }}
        onEnded={(event) => {
          setPlaying(false)
          handlers.current?.video.onEnded?.(event)
        }}
        onError={(event) => handlers.current?.video.onError?.(event)}
        onLoadStart={(event) => handlers.current?.video.onLoadStart?.(event)}
        onLoadedMetadata={(event) => handlers.current?.video.onLoadedMetadata?.(event)}
        onPause={(event) => {
          setPlaying(false)
          handlers.current?.video.onPause?.(event)
        }}
        onPlay={(event) => {
          setPlaying(true)
          setBegun(true)
          handlers.current?.video.onPlay?.(event)
        }}
        onPlaying={(event) => handlers.current?.video.onPlaying?.(event)}
        onProgress={(event) => handlers.current?.video.onProgress?.(event)}
        onRateChange={(event) => handlers.current?.video.onRateChange?.(event)}
        onSeeked={(event) => handlers.current?.video.onSeeked?.(event)}
        onStalled={(event) => handlers.current?.video.onStalled?.(event)}
        onTimeUpdate={(event) => handlers.current?.video.onTimeUpdate?.(event)}
        onVolumeChange={(event) => handlers.current?.video.onVolumeChange?.(event)}
        onWaiting={(event) => handlers.current?.video.onWaiting?.(event)}
        playsInline
        poster={poster}
        preload={preload}
        ref={video}
        src={src}
      >
        {children}
      </video>
      {/* Before the controls, so their loading and error layers cover it. */}
      {noAudio ? <span className={styles.noAudio}>No audio</span> : null}
      {Chrome ? (
        // oxlint-disable-next-line react/static-components -- a module's export, the same on every render
        <Chrome
          begun={begun}
          handlersRef={handlers}
          handoffRef={handoff}
          initialMuted={initialMuted}
          loop={loop}
          onMove={onMove}
          onQualityChange={onQualityChange}
          onRetry={onRetry}
          ownsReload={ownsReload}
          qualities={qualities}
          quality={quality}
          rootRef={root}
          src={src}
          unavailable={unavailable}
          videoRef={video}
        />
      ) : !playing && !failed ? (
        <button
          aria-keyshortcuts="K Space"
          aria-label="Play"
          className={playButton.root}
          onClick={toggle}
          ref={(node) => () => {
            // Runs as the button leaves the page, while it still has focus to report.
            if (node && document.activeElement === node) handoff.current = true
          }}
          type="button"
        >
          <Icon name="play-filled" size={32} />
        </button>
      ) : null}
      {noScript ? (
        <noscript>
          <div className={styles.noScript}>{noScript}</div>
        </noscript>
      ) : null}
    </div>
  )
}
