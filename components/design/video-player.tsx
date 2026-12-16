'use client'

import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'

import { CaptionBox, useCaptions } from '@/components/design/video-captions'
import {
  RESTORED_VOLUME,
  VideoControls,
  type VideoStatus,
} from '@/components/design/video-controls'

import styles from './video-player.module.css'

/** How long the controls stay up after the last click on the picture, key press or mouse move. */
export const IDLE_MS = 1500

const MOVE_THROTTLE_MS = 150
const SETTLE_MS = 200
/** `HTMLMediaElement.NETWORK_NO_SOURCE`: no source was found, or the one found failed. */
const NETWORK_NO_SOURCE = 3
const FRAME_MS = 40
const SMOOTH_BELOW_SECONDS = 60

/** A volume and whether it is switched off, as the player and its owner share them. */
export interface VideoSound {
  muted: boolean
  /** From 0 to 1. */
  volume: number
}

/** A click on the speaker: mutes, or unmutes, and a silent video comes back at a quarter volume. */
export function toggleSound({ muted, volume }: VideoSound): VideoSound {
  if (!muted && volume > 0) return { muted: true, volume }
  return { muted: false, volume: volume > 0 ? volume : RESTORED_VOLUME }
}

/** Dragging the volume slider to the bottom mutes. Any other volume turns the sound on. */
export function soundFromVolume(volume: number): VideoSound {
  const clamped = Math.min(1, Math.max(0, volume))
  return { muted: clamped === 0, volume: clamped }
}

/** The state of the clip from what the video element reports. */
export function statusOf(paused: boolean, ended: boolean): VideoStatus {
  return ended ? 'ended' : paused ? 'paused' : 'playing'
}

const TOUCH_ONLY = '(any-hover: none) and (any-pointer: coarse)'

function subscribeTouchOnly(notify: () => void) {
  const query = matchMedia(TOUCH_ONLY)
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}

/** A phone or tablet with no mouse. Reddit leaves the quality choice out there. */
function useTouchOnly(): boolean {
  return useSyncExternalStore(
    subscribeTouchOnly,
    () => matchMedia(TOUCH_ONLY).matches,
    () => false,
  )
}

/** Focus inside the box that came from the keyboard, not from a click, which leaves none to keep. */
function hasKeyboardFocus(box: HTMLElement | null): boolean {
  const active = document.activeElement
  return !!box && !!active && box.contains(active) && active.matches(':focus-visible')
}

interface FullscreenVideo extends HTMLVideoElement {
  webkitEnterFullscreen?: () => void
}

interface VideoPlayerProps {
  /**
   * The address of a WebVTT captions file. The player loads it once the clip starts, with a
   * hidden `<track>`, and draws the cues itself. A file that is missing, unreadable or empty
   * leaves out the CC button and the menu row. The video is fetched with `crossorigin`, so the
   * file's host must allow it. That is decided when a source starts, so pass `captions` with the
   * `src` it belongs to: one that arrives later still loads, but the browser may refuse a file
   * from another origin, which leaves the captions out and never interrupts the clip.
   */
  captions?: string
  /** `<source>` elements, when the video has no single `src`. Captions come from `captions`. */
  children?: ReactNode
  /** Starts with captions on, as the owner remembered the choice. Needs `captions`. */
  initialCaptions?: boolean
  /** Starts silent. */
  initialMuted?: boolean
  /** The starting volume, from 0 to 1. */
  initialVolume?: number
  /** Names the player for a screen reader, such as the post's title. */
  label: string
  /** Starts over at the end, as a short silent loop does. */
  loop?: boolean
  /** Called with the new choice when someone turns captions on or off. */
  onCaptionsChange?: (on: boolean) => void
  /** Called with a quality label such as `720p`, or `null` for Auto, when someone chooses one. */
  onQualityChange?: (quality: string | null) => void
  /** Called after the sound changes, with the volume and whether it is muted. */
  onVolumeChange?: (sound: VideoSound) => void
  /** The picture shown before the first play. */
  poster?: string
  /** The quality labels the stream offers. Without them, or on a phone, the menu has no quality row. */
  qualities?: readonly string[]
  /** The quality in use: a label from `qualities`, or `null` for Auto. */
  quality?: string | null
  preload?: 'none' | 'metadata' | 'auto'
  src?: string
  /** The `<video>` element, for an island that loads its own source or plays and pauses it. */
  videoRef?: Ref<HTMLVideoElement>
}

/**
 * A video with its own controls. It keeps only what the person is doing to the player: the
 * media events, the idle timer, dragging, hover and fullscreen. It fills its parent, so the
 * parent sets the shape.
 *
 * @summary a video that draws its own controls over the picture
 */
export function VideoPlayer({
  captions,
  children,
  initialCaptions = false,
  initialMuted = false,
  initialVolume = RESTORED_VOLUME,
  label,
  loop,
  onCaptionsChange,
  onQualityChange,
  onVolumeChange,
  poster,
  preload = 'metadata',
  qualities,
  quality = null,
  src,
  videoRef,
}: VideoPlayerProps) {
  const root = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  useImperativeHandle(videoRef, () => video.current as HTMLVideoElement, [])

  const [paused, setPaused] = useState(true)
  const [ended, setEnded] = useState(false)
  const [started, setStarted] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [sound, setSound] = useState<VideoSound>({ muted: initialMuted, volume: initialVolume })
  const [idle, setIdle] = useState(true)
  const [volumeOpen, setVolumeOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [captionsOn, setCaptionsOn] = useState(initialCaptions)
  // Changing `crossorigin` under a loaded source can reload it, so it is decided once per source:
  // a captions address that arrives later must not interrupt the clip.
  const [access, setAccess] = useState<{ crossOrigin: 'anonymous' | undefined; src?: string }>({
    crossOrigin: captions ? 'anonymous' : undefined,
    src,
  })
  if (access.src !== src) setAccess({ crossOrigin: captions ? 'anonymous' : undefined, src })
  const touchOnly = useTouchOnly()
  // The file loads only once the clip starts, so a feed of videos fetches no captions.
  const track = useCaptions(started ? captions : undefined, captionsOn, chooseCaptions)

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastMove = useRef(0)
  const overBar = useRef(false)
  const overVolume = useRef(false)
  const seeking = useRef(false)
  const adjusting = useRef(false)
  // Only the first render's sound starts the video; later changes belong to the person.
  const [start] = useState<VideoSound>({ muted: initialMuted, volume: initialVolume })
  const reported = useRef<VideoSound>({ muted: initialMuted, volume: initialVolume })
  const soundStarted = useRef(false)
  const settling = useRef(false)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pictureClicked = useRef(false)
  const restoreFocus = useRef(false)
  const menuOpen = useRef(false)
  const speedNow = useRef(1)
  // The press that closed the menu on the picture: its click is that press's, not a play toggle.
  const dismissPress = useRef<globalThis.PointerEvent | null>(null)

  const status = statusOf(paused, ended)

  function sync() {
    const element = video.current
    if (!element) return
    setPaused(element.paused)
    setEnded(element.ended)
    setTime(element.currentTime)
    setDuration(Number.isFinite(element.duration) ? element.duration : 0)
    setSound({ muted: element.muted, volume: element.volume })
  }

  function reportSound() {
    const element = video.current
    if (!element) return
    const next = { muted: element.muted, volume: element.volume }
    const same = next.muted === reported.current.muted && next.volume === reported.current.volume
    reported.current = next
    // Right after the starting sound is applied, a browser may report its own values late.
    if (same || settling.current) return
    onVolumeChange?.(next)
  }

  // The starting sound is applied once. Cache Components hides a page the reader leaves instead
  // of unmounting it, and its effects run again when the reader comes back.
  useEffect(() => {
    const element = video.current
    if (!element) return
    if (!soundStarted.current) {
      soundStarted.current = true
      element.volume = start.volume
      element.muted = start.muted
      reported.current = { muted: element.muted, volume: element.volume }
      settling.current = true
      settleTimer.current = setTimeout(() => (settling.current = false), SETTLE_MS)
    }
    sync()
  }, [start])

  // A hidden page keeps its video element, so it would keep playing, or stay fullscreen, out of
  // sight. Its timers and drags stop with it, so it comes back at rest.
  useLayoutEffect(() => {
    const element = video.current
    const box = root.current
    return () => {
      element?.pause()
      if (box && document.fullscreenElement === box) {
        Promise.resolve(document.exitFullscreen()).catch(() => {})
      }
      clearTimeout(timer.current)
      clearTimeout(settleTimer.current)
      settling.current = false
      overBar.current = false
      overVolume.current = false
      seeking.current = false
      adjusting.current = false
      menuOpen.current = false
      dismissPress.current = null
      setIdle(true)
      setVolumeOpen(false)
      setSettingsOpen(false)
    }
  }, [])

  // A source that fails reports the error on the `<source>`, which doesn't bubble: capture it.
  useEffect(() => {
    const element = video.current
    if (!element) return
    // Only the video itself or its last `<source>` failing means no source is left. An earlier
    // `<source>` has a fallback, and a caption `<track>` is not the picture.
    const fail = (event: Event) => {
      const sources = element.querySelectorAll('source')
      if (event.target !== element && event.target !== sources[sources.length - 1]) return
      element.pause()
      sync()
    }
    element.addEventListener('error', fail, true)
    return () => element.removeEventListener('error', fail, true)
  }, [])

  useEffect(() => {
    if (started && restoreFocus.current) {
      restoreFocus.current = false
      root.current?.querySelector<HTMLElement>('[data-play]')?.focus()
    }
  }, [started])

  useEffect(() => {
    if (status !== 'playing' || duration >= SMOOTH_BELOW_SECONDS) return
    let frame = 0
    let last = 0
    const tick = (now: number) => {
      if (now - last >= FRAME_MS) {
        last = now
        setTime(video.current?.currentTime ?? 0)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [status, duration])

  useEffect(() => {
    const change = () => setFullscreen(document.fullscreenElement === root.current)
    change()
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])

  // In fullscreen the browser takes Escape to leave it. Where it lets a page keep the key while
  // a menu is open, Escape only closes the menu.
  useEffect(() => {
    if (!settingsOpen || !fullscreen) return
    const keyboard = (
      navigator as Navigator & {
        keyboard?: { lock?: (keys: string[]) => Promise<void>; unlock?: () => void }
      }
    ).keyboard
    Promise.resolve(keyboard?.lock?.(['Escape'])).catch(() => {})
    return () => keyboard?.unlock?.()
  }, [settingsOpen, fullscreen])

  function poke() {
    setIdle(false)
    clearTimeout(timer.current)
    if (overBar.current || seeking.current || menuOpen.current) return
    timer.current = setTimeout(() => setIdle(true), IDLE_MS)
  }

  function hideAtOnce() {
    clearTimeout(timer.current)
    setIdle(true)
  }

  function move(event: PointerEvent) {
    // A finger reveals nothing: the tap that follows belongs to the picture.
    if (event.pointerType === 'touch') return
    const now = Date.now()
    if (now - lastMove.current < MOVE_THROTTLE_MS) return
    lastMove.current = now
    poke()
  }

  // Whoever starts the clip, a button that has keyboard focus is about to go: keep the focus.
  function played() {
    if (!started && hasKeyboardFocus(root.current)) restoreFocus.current = true
    setStarted(true)
    sync()
  }

  function focused(event: FocusEvent) {
    if (event.target.matches(':focus-visible')) poke()
  }

  // The first click of a double click: did the picture take it, or a button on top?
  function noteClick(event: MouseEvent) {
    if (event.detail <= 1) pictureClicked.current = event.target === video.current
  }

  // A finger down means no mouse is over the controls any more: whatever hover was last
  // recorded is stale, and would hold the bar up for good.
  function down(event: PointerEvent) {
    if (dismissPress.current !== event.nativeEvent) dismissPress.current = null
    if (event.pointerType === 'touch') {
      overBar.current = false
      overVolume.current = false
      setVolumeOpen(false)
    } else {
      poke()
    }
  }

  function enter(event: PointerEvent) {
    if (event.pointerType !== 'touch') poke()
  }

  function leave(event: PointerEvent) {
    if (event.pointerType !== 'touch' && !seeking.current && !menuOpen.current) hideAtOnce()
  }

  // Opening the menu closes the volume pop-up, and the bar stays up for as long as it is open.
  function changeMenu(open: boolean) {
    menuOpen.current = open
    setSettingsOpen(open)
    if (open) {
      overVolume.current = false
      pictureClicked.current = false
      setVolumeOpen(false)
      clearTimeout(timer.current)
      setIdle(false)
    } else {
      // The panel under the pointer is gone, and the bar may never be told the pointer left.
      overBar.current = false
      poke()
    }
  }

  // The browser puts a video back to its default speed whenever it loads a source.
  function chooseSpeed(next: number) {
    speedNow.current = next
    setSpeed(next)
    const element = video.current
    if (!element) return
    element.defaultPlaybackRate = next
    element.playbackRate = next
  }

  // Something else changed the speed, such as the owner's own script: show it.
  function followSpeed() {
    const element = video.current
    if (!element) return
    if (element.playbackRate === speedNow.current) return
    speedNow.current = element.playbackRate
    element.defaultPlaybackRate = element.playbackRate
    setSpeed(element.playbackRate)
  }

  function chooseCaptions(on: boolean) {
    setCaptionsOn(on)
    onCaptionsChange?.(on)
  }

  function togglePlay() {
    const element = video.current
    if (!element) return
    if (element.paused || element.ended) {
      if (element.ended) element.currentTime = 0
      // A source that failed leaves `play()` waiting forever: load it again, so it fails again.
      if (element.networkState === NETWORK_NO_SOURCE) element.load()
      Promise.resolve(element.play()).catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        element.pause()
        sync()
      })
    } else {
      element.pause()
    }
  }

  function toggleFullscreen() {
    const element = video.current as FullscreenVideo | null
    const box = root.current
    if (!element || !box) return
    if (document.fullscreenElement === box) {
      Promise.resolve(document.exitFullscreen()).catch(() => {})
    } else if (box.requestFullscreen) {
      Promise.resolve(box.requestFullscreen()).catch(() => {})
    } else {
      element.webkitEnterFullscreen?.()
    }
  }

  function applySound(next: VideoSound) {
    const element = video.current
    if (!element) return
    settling.current = false
    element.volume = next.volume
    element.muted = next.muted
    sync()
  }

  // A click toggles at once, like reddit.com. The second click of a double click is skipped,
  // and the double click undoes the first, so the clip ends where it was and goes fullscreen.
  function clickPicture(event: MouseEvent) {
    // The click that ends the press which closed the menu only closes it.
    if (dismissPress.current) {
      dismissPress.current = null
      pictureClicked.current = false
      return
    }
    if (event.detail >= 2) return
    togglePlay()
    poke()
  }

  // Undo only a first click the picture took: the big play button's click is not the picture's.
  function doubleClickPicture() {
    if (pictureClicked.current) togglePlay()
    pictureClicked.current = false
    toggleFullscreen()
  }

  function seek(seconds: number) {
    const element = video.current
    if (!element || !(duration > 0)) return
    element.currentTime = seconds
    sync()
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- these listeners only restart the idle timer; every control inside is a real button or slider
    <div
      aria-label={label}
      className={styles.root}
      onClickCapture={noteClick}
      onFocus={focused}
      onKeyDown={poke}
      onPointerCancel={() => (dismissPress.current = null)}
      onPointerDown={down}
      onPointerEnter={enter}
      onPointerLeave={leave}
      onPointerMove={move}
      ref={root}
      role="group"
    >
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- the captions `<track>` is added once the clip starts, which the rule can't see */}
      <video
        className={styles.video}
        crossOrigin={access.crossOrigin}
        loop={loop}
        onClick={clickPicture}
        onDoubleClick={doubleClickPicture}
        onDurationChange={sync}
        onEmptied={sync}
        onEnded={sync}
        onLoadedMetadata={sync}
        onPause={sync}
        onPlay={played}
        onPlaying={sync}
        onRateChange={followSpeed}
        onSeeked={sync}
        onTimeUpdate={sync}
        onVolumeChange={() => {
          sync()
          reportSound()
        }}
        playsInline
        poster={poster}
        preload={preload}
        ref={video}
        src={src}
      >
        {children}
        {started && captions ? (
          <track
            key={captions}
            kind="captions"
            label="Captions"
            ref={track.trackRef}
            src={captions}
          />
        ) : null}
      </video>
      {/* The menu takes the picture's lower half, so the box steps aside while it is open. */}
      {captionsOn && track.available && !settingsOpen ? <CaptionBox lines={track.lines} /> : null}
      <VideoControls
        bigPlay={!started}
        captions={captionsOn}
        currentTime={time}
        duration={duration}
        fullscreen={fullscreen}
        idle={idle && !settingsOpen}
        muted={sound.muted}
        onBarHoverChange={(over) => {
          overBar.current = over
          if (over) {
            clearTimeout(timer.current)
            setIdle(false)
          } else {
            poke()
          }
        }}
        onCaptionsChange={track.available ? chooseCaptions : undefined}
        onFullscreenToggle={toggleFullscreen}
        onMuteToggle={() => applySound(toggleSound(sound))}
        onPlayToggle={togglePlay}
        onQualityChange={onQualityChange}
        onSeek={seek}
        onSeekDrag={(active) => {
          seeking.current = active
          if (active) {
            clearTimeout(timer.current)
            setIdle(false)
          } else {
            poke()
          }
        }}
        onSettingsDismiss={(event) => {
          if (event.target === video.current) dismissPress.current = event
        }}
        onSettingsOpenChange={changeMenu}
        onSpeedChange={chooseSpeed}
        onVolumeChange={(volume) => applySound(soundFromVolume(volume))}
        onVolumeDrag={(active) => {
          adjusting.current = active
          if (!active) setVolumeOpen(overVolume.current)
        }}
        onVolumeOpenChange={(open) => {
          overVolume.current = open
          if (open && menuOpen.current) changeMenu(false)
          if (open || !adjusting.current) setVolumeOpen(open)
        }}
        qualities={touchOnly ? undefined : qualities}
        quality={quality}
        settingsOpen={settingsOpen}
        speed={speed}
        status={status}
        volume={sound.volume}
        volumeOpen={volumeOpen}
      />
    </div>
  )
}
