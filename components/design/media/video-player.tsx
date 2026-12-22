'use client'

import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'

import { useVideoRecovery, type VideoFailure } from '@/components/design/media/use-video-recovery'
import { CaptionBox, useCaptions } from '@/components/design/media/video-captions'
import {
  RESTORED_VOLUME,
  sliderFromVolume,
  VideoControls,
  volumeFromSlider,
  volumeKeyTarget,
  type VideoStatus,
} from '@/components/design/media/video-controls'

import styles from './video-player.module.css'

/** How long the controls stay up after the last click on the picture, key press or mouse move. */
export const IDLE_MS = 1500

const MOVE_THROTTLE_MS = 150
const SETTLE_MS = 200
/** `HTMLMediaElement.NETWORK_NO_SOURCE`: no source was found, or the one found failed. */
const NETWORK_NO_SOURCE = 3
const FRAME_MS = 40
const SMOOTH_BELOW_SECONDS = 60
/** Seconds the arrow keys, and J and L, move the clip. */
const SEEK_KEYS: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, j: -10, l: 10 }

/** `HTMLMediaElement.HAVE_FUTURE_DATA`: enough to play from here. Less than this is stuck. */
const HAVE_FUTURE_DATA = 3

const FAILURE_TEXT: Record<VideoFailure, string> = {
  network: 'This video is no longer available.',
  unplayable: 'This video cannot be played.',
}

interface VideoErrorProps {
  /** Screen readers announce the message as it appears. Off for a clip no one has started. */
  announce?: boolean
  failure: VideoFailure
  onDoubleClick?: () => void
  ref?: Ref<HTMLDivElement>
}

/** The black message that covers a player whose video failed. */
export function VideoError({ announce = true, failure, onDoubleClick, ref }: VideoErrorProps) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the double click only repeats the F key
    <div
      className={styles.error}
      data-error
      onDoubleClick={onDoubleClick}
      ref={ref}
      role={announce ? 'alert' : undefined}
      tabIndex={-1}
    >
      {FAILURE_TEXT[failure]}
    </div>
  )
}

/** The reddit.com spinner: a faint ring with a half circle turning on it. */
function LoadingSpinner() {
  return (
    <div className={styles.loading} data-loading>
      <svg aria-hidden="true" className={styles.spinner} focusable="false" viewBox="0 0 120 120">
        <circle
          cx="60"
          cy="60"
          fill="none"
          r="54"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="8"
        />
        <circle
          cx="60"
          cy="60"
          fill="none"
          pathLength="100"
          r="54"
          stroke="currentColor"
          strokeDasharray="100"
          strokeDashoffset="50"
          strokeOpacity="0.75"
          strokeWidth="10"
        />
      </svg>
    </div>
  )
}

/** A volume and whether it is switched off, as the player and its owner share them. */
interface VideoSound {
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
  /** A player with the browser's own controls, which covers this one when JavaScript is off. */
  noScript?: ReactNode
  /** Called with the new choice when someone turns captions on or off. */
  onCaptionsChange?: (on: boolean) => void
  /** Called with a quality label such as `720p`, or `null` for Auto, when someone chooses one. */
  onQualityChange?: (quality: string | null) => void
  /** Called after the sound changes, with the volume and whether it is muted. */
  onVolumeChange?: (sound: VideoSound) => void
  /**
   * The owner loads and reloads the source itself, as an island does with hls.js. The player
   * then never calls `load()` or retries a failed load, and leaves the element's errors to the
   * owner. Turn it off to hand a source that failed back to the player's own recovery.
   */
  ownsReload?: boolean
  /** The picture shown before the first play. */
  poster?: string
  /** A small, low-resolution copy of the clip for the preview over the progress bar. See `VideoControls`. */
  preview?: string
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
  noScript,
  onCaptionsChange,
  onQualityChange,
  onVolumeChange,
  ownsReload = false,
  poster,
  preload = 'metadata',
  preview,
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
  const [stalled, setStalled] = useState(false)
  const [recovering, setRecovering] = useState(false)
  // Changing `crossorigin` under a loaded source can reload it, so it is decided once per source:
  // a captions address that arrives later must not interrupt the clip.
  const [access, setAccess] = useState<{ crossOrigin: 'anonymous' | undefined; src?: string }>({
    crossOrigin: captions ? 'anonymous' : undefined,
    src,
  })
  if (access.src !== src) {
    setAccess({ crossOrigin: captions ? 'anonymous' : undefined, src })
  }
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
  const errorBox = useRef<HTMLDivElement | null>(null)
  const refocus = useRef(false)
  const refocusRoot = useRef(false)
  const recovery = useVideoRecovery({
    onChange: sync,
    onFail: resetControls,
    ownsReload,
    src,
    video,
  })
  const { failure } = recovery
  const restoreFocus = useRef(false)
  const stallFrame = useRef(0)
  const menuOpen = useRef(false)
  const speedNow = useRef(1)
  // The press that closed the menu on the picture: its click is that press's, not a play toggle.
  const dismissPress = useRef<globalThis.PointerEvent | null>(null)

  const status = statusOf(paused, ended)
  const loading = (stalled || recovering) && status === 'playing' && !failure

  function sync() {
    const element = video.current
    if (!element) return
    // While the clip reloads, the controls show what the viewer asked for, and the sound stays real.
    if (recovery.active()) {
      setPaused(!recovery.intent.current.playing)
      setEnded(false)
      setTime(recovery.intent.current.time)
    } else {
      setPaused(element.paused)
      setEnded(element.ended)
      setTime(element.currentTime)
    }
    setRecovering(recovery.active() && recovery.intent.current.playing)
    if (Number.isFinite(element.duration)) setDuration(element.duration)
    else if (!recovery.active()) setDuration(0)
    setSound({ muted: element.muted, volume: element.volume })
  }

  // Reddit's rule: one frame after a wait or a play that can't start, and only if it still can't.
  // A quick start or a seek inside buffered data has moved on by then, so nothing flashes.
  function awaitData() {
    const element = video.current
    if (!element || element.paused || element.readyState >= HAVE_FUTURE_DATA) return
    cancelAnimationFrame(stallFrame.current)
    stallFrame.current = requestAnimationFrame(() => {
      const current = video.current
      if (current && !current.paused && current.readyState < HAVE_FUTURE_DATA) {
        setStalled(true)
      }
    })
  }

  function dataArrived() {
    cancelAnimationFrame(stallFrame.current)
    setStalled(false)
  }

  useEffect(
    () => () => {
      cancelAnimationFrame(stallFrame.current)
    },
    [],
  )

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
    // `sync` reads refs and stable setters only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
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

  // The controls go with the message, and so does the focus that was on one of them.
  function resetControls() {
    refocus.current = !!root.current?.contains(document.activeElement)
    hideAtOnce()
    overBar.current = false
    overVolume.current = false
    seeking.current = false
    adjusting.current = false
    menuOpen.current = false
    setSettingsOpen(false)
    setVolumeOpen(false)
  }

  // The message holds the focus the controls had, so the keys still work, and F can leave fullscreen.
  useEffect(() => {
    if (failure && refocus.current) {
      refocus.current = false
      errorBox.current?.focus({ preventScroll: true })
    }
    if (!failure && refocusRoot.current) {
      refocusRoot.current = false
      const active = document.activeElement
      if (!active || active === document.body) root.current?.focus({ preventScroll: true })
    }
  }, [failure])

  // A hidden Activity drops the message without detaching its ref, which would leave the flag set
  // for the next show. A passive cleanup runs after the ref's own and clears it.
  useEffect(
    () => () => {
      refocusRoot.current = false
    },
    [],
  )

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
        if (!recovery.active()) setTime(video.current?.currentTime ?? 0)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // `recovery.active` reads a ref.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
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
    awaitData()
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
    // While the clip reloads, a press changes what the clip will do once it is back.
    if (recovery.active()) {
      const playing = !recovery.intent.current.playing
      // Play on a clip that was sent to its end starts it over.
      if (playing && duration > 0 && recovery.intent.current.time >= duration) recovery.seek(0)
      recovery.setPlaying(playing)
      if (playing) played()
      return
    }
    if (element.paused || element.ended) {
      if (element.ended) recovery.place(0)
      // A source that failed leaves `play()` waiting forever: load it again, so it fails again.
      if (!ownsReload && element.networkState === NETWORK_NO_SOURCE) element.load()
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
      try {
        element.webkitEnterFullscreen?.()
      } catch {
        // Safari refuses until the clip's size is known.
      }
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

  // Seeks, and volume steps, read the video, not the last render: a held key repeats faster than one.
  function seekBy(seconds: number): boolean {
    const element = video.current
    if (!element) return false
    const resting = recovery.active()
    const length = resting ? duration : element.duration
    if (!(length > 0) || !Number.isFinite(length)) return false
    const from = resting ? recovery.intent.current.time : element.currentTime
    moveTo(Math.min(length, Math.max(0, from + seconds)))
    return true
  }

  function nudgeVolume(key: string): boolean {
    const element = video.current
    if (!element) return false
    const position = element.muted ? 0 : sliderFromVolume(element.volume)
    const target = volumeKeyTarget(key, position)
    if (target === null) return false
    applySound(soundFromVolume(volumeFromSlider(target)))
    return true
  }

  function restart() {
    moveTo(0)
  }

  // While the clip reloads the move goes to the intent, which the bar shows at once.
  function moveTo(seconds: number) {
    const element = video.current
    if (!element) return
    if (recovery.active()) {
      recovery.seek(seconds, !loop && duration > 0 && seconds >= duration)
      return
    }
    recovery.place(seconds)
    sync()
  }

  // Only keys pressed with focus inside the player come here. A button keeps its Space and Enter,
  // a slider its arrows, and the open menu all of its keys.
  function shortcut(event: KeyboardEvent) {
    poke()
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    if (event.ctrlKey || event.metaKey || event.altKey || menuOpen.current) return
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    if (failure && key !== 'f') return
    // Before the first play the page keeps every key but these.
    if (!started && !['k', ' ', 'f'].includes(key)) return
    if (event.shiftKey && (key === ' ' || key.startsWith('Arrow'))) return
    const target = event.target
    if (target instanceof Element) {
      if ((key === ' ' || key === 'Enter') && target.closest('button')) return
      if (key.startsWith('Arrow') && target.matches('input[type="range"]')) return
    }
    let handled = true
    if (Object.hasOwn(SEEK_KEYS, key)) {
      handled = seekBy(SEEK_KEYS[key] ?? 0)
    } else if (key === 'ArrowUp' || key === 'ArrowDown') {
      handled = nudgeVolume(key)
    } else {
      // A held key repeats a seek or a volume step, but never a switch: it is taken, and does nothing.
      const toggles: Record<string, (() => void) | undefined> = {
        ' ': togglePlay,
        '0': restart,
        c: track.available ? () => chooseCaptions(!captionsOn) : undefined,
        f: toggleFullscreen,
        k: togglePlay,
        m: () => applySound(toggleSound(sound)),
      }
      const action = Object.hasOwn(toggles, key) ? toggles[key] : undefined
      if (action) {
        if (!event.repeat) action()
      } else {
        handled = false
      }
    }
    if (handled) event.preventDefault()
  }

  function seek(seconds: number) {
    if (!(duration > 0)) return
    moveTo(seconds)
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- these listeners only restart the idle timer; every control inside is a real button or slider
    <div
      aria-label={label}
      className={styles.root}
      onClickCapture={noteClick}
      onFocus={focused}
      onKeyDown={shortcut}
      onPointerCancel={() => (dismissPress.current = null)}
      onPointerDown={down}
      onPointerEnter={enter}
      onPointerLeave={leave}
      onPointerMove={move}
      ref={root}
      role="group"
      tabIndex={-1}
    >
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- the captions `<track>` is added once the clip starts, which the rule can't see */}
      <video
        className={styles.video}
        crossOrigin={access.crossOrigin}
        loop={loop}
        onCanPlay={dataArrived}
        onClick={clickPicture}
        onDoubleClick={doubleClickPicture}
        onDurationChange={sync}
        onEmptied={() => {
          dataArrived()
          sync()
        }}
        onEnded={() => {
          dataArrived()
          sync()
        }}
        onError={(event) => {
          // React bubbles a `<source>`'s error here, and an earlier source has a fallback.
          if (event.target !== event.currentTarget) return
          dataArrived()
          sync()
        }}
        onLoadStart={() => {
          // Our own reload keeps whatever is showing until it succeeds or fails again.
          recovery.onLoadStart()
        }}
        onLoadedMetadata={() => {
          recovery.onLoadedMetadata()
          sync()
        }}
        onPause={() => {
          dataArrived()
          recovery.onPause()
          sync()
        }}
        onPlay={played}
        onPlaying={() => {
          dataArrived()
          recovery.onPlaying()
          sync()
        }}
        onProgress={recovery.onProgress}
        onRateChange={followSpeed}
        onSeeked={() => {
          recovery.onSeeked()
          sync()
        }}
        onStalled={awaitData}
        onTimeUpdate={() => {
          recovery.onProgress()
          sync()
        }}
        onVolumeChange={() => {
          sync()
          reportSound()
        }}
        onWaiting={awaitData}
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
      {failure ? (
        <VideoError
          announce={started}
          failure={failure}
          onDoubleClick={toggleFullscreen}
          ref={(node) => {
            errorBox.current = node
            return () => {
              // Runs as the message leaves the page, while it still has focus to report.
              refocusRoot.current = !!node && document.activeElement === node
            }
          }}
        />
      ) : (
        <>
          {/* The menu takes the picture's lower half, so the box steps aside while it is open. */}
          {captionsOn && track.available && !settingsOpen ? (
            <CaptionBox lines={track.lines} />
          ) : null}
          {loading ? <LoadingSpinner /> : null}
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
            preview={preview}
            qualities={touchOnly ? undefined : qualities}
            quality={quality}
            settingsOpen={settingsOpen}
            speed={speed}
            status={status}
            volume={sound.volume}
            volumeOpen={volumeOpen}
          />
        </>
      )}
      {noScript ? (
        <noscript>
          <div className={styles.noScript}>{noScript}</div>
        </noscript>
      ) : null}
    </div>
  )
}
