'use client'

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type Ref,
  type RefObject,
} from 'react'

import { RESTORED_VOLUME } from '@/components/design/media/restored-volume'
import { useVideoRecovery, type VideoFailure } from '@/components/design/media/use-video-recovery'
import { VideoControls, type VideoStatus } from '@/components/design/media/video-controls'
import {
  sliderFromVolume,
  volumeFromSlider,
  volumeKeyTarget,
} from '@/components/design/media/video-volume'
import { Button } from '@/components/design/ui/button'

import styles from './video-player.module.css'

/** How long the controls stay up after the last click on the picture, key press or mouse move. */
export const IDLE_MS = 1500

const MOVE_THROTTLE_MS = 150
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
  /** Tries the clip again. Without it there is no button. */
  onRetry?: () => void
  ref?: Ref<HTMLDivElement>
}

/** The black message that covers a player whose video failed. */
export function VideoError({
  announce = true,
  failure,
  onDoubleClick,
  onRetry,
  ref,
}: VideoErrorProps) {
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
      {onRetry ? (
        <Button onClick={onRetry} size="sm" variant="secondary">
          Try again
        </Button>
      ) : null}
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

/** Focus inside the box that came from the keyboard, not from a click. */
function hasKeyboardFocus(box: HTMLElement | null): boolean {
  const active = document.activeElement
  return !!box && !!active && box.contains(active) && active.matches(':focus-visible')
}

type DivProps = ComponentProps<'div'>
type VideoProps = ComponentProps<'video'>

/** What the shell hands on to the loaded half: the events of its box and of its `<video>`. */
export interface PlayerHandlers {
  root: Pick<
    DivProps,
    | 'onClickCapture'
    | 'onFocus'
    | 'onKeyDown'
    | 'onPointerCancel'
    | 'onPointerDown'
    | 'onPointerEnter'
    | 'onPointerLeave'
    | 'onPointerMove'
  >
  video: Pick<
    VideoProps,
    | 'onCanPlay'
    | 'onClick'
    | 'onDoubleClick'
    | 'onDurationChange'
    | 'onEmptied'
    | 'onEnded'
    | 'onError'
    | 'onLoadStart'
    | 'onLoadedMetadata'
    | 'onPause'
    | 'onPlay'
    | 'onPlaying'
    | 'onProgress'
    | 'onRateChange'
    | 'onSeeked'
    | 'onStalled'
    | 'onTimeUpdate'
    | 'onVolumeChange'
    | 'onWaiting'
  >
}

interface FullscreenVideo extends HTMLVideoElement {
  webkitEnterFullscreen?: () => void
}

interface VideoChromeProps {
  /** The clip played before this loaded. */
  begun: boolean
  /** Focus was on the shell's Play button when it left. */
  handoffRef: RefObject<boolean>
  handlersRef: RefObject<PlayerHandlers | null>
  initialMuted: boolean
  loop?: boolean
  /** The viewer moved the video, with a key or the slider, to this time. */
  onMove?: (seconds: number) => void
  onQualityChange?: (quality: string | null) => void
  onRetry?: () => void
  ownsReload: boolean
  qualities?: readonly string[]
  quality: string | null
  rootRef: RefObject<HTMLDivElement | null>
  src?: string
  unavailable?: boolean
  videoRef: RefObject<HTMLVideoElement | null>
}

/**
 * Everything of `VideoPlayer` but its box and `<video>`: the controls, the error message and what
 * the reader is doing to the player. It loads once a video is drawn.
 *
 * @summary the loaded half of the video player
 */
export function VideoChrome({
  begun,
  handoffRef,
  handlersRef,
  initialMuted,
  loop,
  onMove,
  onQualityChange,
  onRetry,
  ownsReload,
  qualities,
  quality,
  rootRef,
  src,
  unavailable = false,
  videoRef,
}: VideoChromeProps) {
  const [paused, setPaused] = useState(true)
  const [ended, setEnded] = useState(false)
  const [started, setStarted] = useState(begun)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [sound, setSound] = useState<VideoSound>({ muted: initialMuted, volume: RESTORED_VOLUME })
  const [idle, setIdle] = useState(true)
  const [volumeOpen, setVolumeOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [stalled, setStalled] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const touchOnly = useTouchOnly()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastMove = useRef(0)
  const overBar = useRef(false)
  const overVolume = useRef(false)
  const seeking = useRef(false)
  const adjusting = useRef(false)
  const pictureClicked = useRef(false)
  const errorBox = useRef<HTMLDivElement | null>(null)
  const refocus = useRef(false)
  const refocusRoot = useRef(false)
  // The big button was clicked, and the start that takes it away is still to come.
  const bigPlayClicked = useRef(false)
  const recovery = useVideoRecovery({
    onChange: sync,
    onFail: resetControls,
    ownsReload,
    src,
    video: videoRef,
  })
  // The owner that never got a source has no element error to report.
  const failure = unavailable ? 'network' : recovery.failure
  const restoreFocus = useRef(false)
  const stallFrame = useRef(0)
  const menuOpen = useRef(false)
  const speedNow = useRef(1)
  // The press that closed the menu on the picture: its click is that press's, not a play toggle.
  const dismissPress = useRef<globalThis.PointerEvent | null>(null)

  const status = statusOf(paused, ended)
  const loading = (stalled || recovering) && status === 'playing' && !failure

  function sync() {
    const element = videoRef.current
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
    const element = videoRef.current
    if (!element || element.paused || element.readyState >= HAVE_FUTURE_DATA) return
    cancelAnimationFrame(stallFrame.current)
    stallFrame.current = requestAnimationFrame(() => {
      const current = videoRef.current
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

  // Reads what the element already has: the shell set the starting sound, and the reader may
  // have changed it since. A hidden page runs this again when the reader comes back.
  useEffect(() => {
    const element = videoRef.current
    if (!element) return
    sync()
    followSpeed()
    // A wait that began before this loaded sent its event already.
    awaitData()
    // `sync` reads refs and stable setters only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A hidden page keeps its video element, so it would keep playing, or stay fullscreen, out of
  // sight. Its timers and drags stop with it, so it comes back at rest.
  useLayoutEffect(() => {
    const element = videoRef.current
    return () => {
      // The box's ref is not set yet when this effect first runs, so it is read from the video.
      const box = element?.parentElement
      element?.pause()
      if (box && document.fullscreenElement === box) {
        Promise.resolve(document.exitFullscreen()).catch(() => {})
      }
      clearTimeout(timer.current)
      overBar.current = false
      overVolume.current = false
      seeking.current = false
      adjusting.current = false
      menuOpen.current = false
      dismissPress.current = null
      bigPlayClicked.current = false
      setIdle(true)
      setVolumeOpen(false)
      setSettingsOpen(false)
    }
  }, [videoRef])

  // The controls go with the message, and so does the focus that was on one of them.
  function resetControls() {
    refocus.current = !!rootRef.current?.contains(document.activeElement)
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
    if (failure) bigPlayClicked.current = false
    if (failure && refocus.current) {
      refocus.current = false
      errorBox.current?.focus({ preventScroll: true })
    }
    if (!failure && refocusRoot.current) {
      refocusRoot.current = false
      const active = document.activeElement
      if (!active || active === document.body) rootRef.current?.focus({ preventScroll: true })
    }
  }, [failure, rootRef])

  // A hidden Activity drops the message without detaching its ref, which would leave the flag set
  // for the next show. A passive cleanup runs after the ref's own and clears it.
  useEffect(
    () => () => {
      refocusRoot.current = false
    },
    [],
  )

  // Focus follows the play control, unless the reader has gone elsewhere. Keyboard focus, and focus
  // on the shell's button, go to the button that replaces it. A click on the big button goes to
  // the box, which hears the keys and shows no ring.
  useEffect(() => {
    const toButton = restoreFocus.current || handoffRef.current
    const toBox = started && bigPlayClicked.current
    if (!toButton && !toBox) return
    bigPlayClicked.current = false
    restoreFocus.current = false
    handoffRef.current = false
    const active = document.activeElement
    if (active && active !== document.body && !rootRef.current?.contains(active)) return
    if (toButton) {
      rootRef.current?.querySelector<HTMLElement>('[data-play], [aria-label="Play"]')?.focus()
    } else {
      rootRef.current?.focus({ preventScroll: true })
    }
  }, [started, handoffRef, rootRef])

  useEffect(() => {
    if (status !== 'playing' || duration >= SMOOTH_BELOW_SECONDS) return
    let frame = 0
    let last = 0
    const tick = (now: number) => {
      if (now - last >= FRAME_MS) {
        last = now
        if (!recovery.active()) setTime(videoRef.current?.currentTime ?? 0)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // `recovery.active` reads a ref.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [status, duration])

  useEffect(() => {
    const change = () => setFullscreen(document.fullscreenElement === rootRef.current)
    change()
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [rootRef])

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
    if (!started && hasKeyboardFocus(rootRef.current)) restoreFocus.current = true
    setStarted(true)
    sync()
    awaitData()
  }

  function focused(event: FocusEvent) {
    if (event.target.matches(':focus-visible')) poke()
  }

  // The first click of a double click: did the picture take it, or a button on top?
  function noteClick(event: MouseEvent) {
    if (event.detail <= 1) pictureClicked.current = event.target === videoRef.current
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
    const element = videoRef.current
    if (!element) return
    element.defaultPlaybackRate = next
    element.playbackRate = next
  }

  // Something else changed the speed, such as the owner's own script: show it.
  function followSpeed() {
    const element = videoRef.current
    if (!element) return
    if (element.playbackRate === speedNow.current) return
    speedNow.current = element.playbackRate
    element.defaultPlaybackRate = element.playbackRate
    setSpeed(element.playbackRate)
  }

  // A new source drops the change events still waiting to fire, so the sound and speed are read.
  function loadStarted() {
    recovery.onLoadStart()
    const element = videoRef.current
    if (element) setSound({ muted: element.muted, volume: element.volume })
    followSpeed()
  }

  function togglePlay() {
    const element = videoRef.current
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
        // A newer start leaves the element playing, and keeps its click.
        if (element.paused) bigPlayClicked.current = false
        if (error instanceof DOMException && error.name === 'AbortError') return
        element.pause()
        sync()
      })
    } else {
      element.pause()
    }
  }

  function toggleFullscreen() {
    const element = videoRef.current as FullscreenVideo | null
    const box = rootRef.current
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
    const element = videoRef.current
    if (!element) return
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
    const element = videoRef.current
    if (!element) return false
    const resting = recovery.active()
    const length = resting ? duration : element.duration
    if (!(length > 0) || !Number.isFinite(length)) return false
    const from = resting ? recovery.intent.current.time : element.currentTime
    moveTo(Math.min(length, Math.max(0, from + seconds)))
    return true
  }

  function nudgeVolume(key: string): boolean {
    const element = videoRef.current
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
    const element = videoRef.current
    if (!element) return
    onMove?.(seconds)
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

  // No dependencies: each render's handlers read that render's state.
  useLayoutEffect(() => {
    handlersRef.current = {
      root: {
        onClickCapture: noteClick,
        onFocus: focused,
        onKeyDown: shortcut,
        onPointerCancel: () => (dismissPress.current = null),
        onPointerDown: down,
        onPointerEnter: enter,
        onPointerLeave: leave,
        onPointerMove: move,
      },
      video: {
        onCanPlay: dataArrived,
        onClick: clickPicture,
        onDoubleClick: doubleClickPicture,
        onDurationChange: sync,
        onEmptied: () => {
          dataArrived()
          sync()
        },
        onEnded: () => {
          dataArrived()
          sync()
        },
        onError: (event) => {
          // React bubbles a `<source>`'s error here, and an earlier source has a fallback.
          if (event.target !== event.currentTarget) return
          dataArrived()
          sync()
        },
        // Our own reload keeps whatever is showing until it succeeds or fails again.
        onLoadStart: loadStarted,
        onLoadedMetadata: () => {
          recovery.onLoadedMetadata()
          sync()
        },
        onPause: () => {
          bigPlayClicked.current = false
          dataArrived()
          recovery.onPause()
          sync()
        },
        onPlay: played,
        onPlaying: () => {
          dataArrived()
          recovery.onPlaying()
          sync()
        },
        onProgress: recovery.onProgress,
        onRateChange: followSpeed,
        onSeeked: () => {
          recovery.onSeeked()
          sync()
        },
        onStalled: awaitData,
        onTimeUpdate: () => {
          recovery.onProgress()
          sync()
        },
        onVolumeChange: sync,
        onWaiting: awaitData,
      },
    }
  })

  return (
    <>
      {failure ? (
        <VideoError
          announce={started}
          failure={failure}
          onDoubleClick={toggleFullscreen}
          onRetry={onRetry}
          ref={(node) => {
            errorBox.current = node
            return () => {
              // Runs as the message leaves the page, while it still has focus to report.
              refocusRoot.current = !!node && node.contains(document.activeElement)
            }
          }}
        />
      ) : (
        <>
          {loading ? <LoadingSpinner /> : null}
          <VideoControls
            bigPlay={!started}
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
            onFullscreenToggle={toggleFullscreen}
            onMuteToggle={() => applySound(toggleSound(sound))}
            onPlayToggle={() => {
              // Before the first play the only button is the big one. Set first: `play` can fire
              // at once.
              if (!started) bigPlayClicked.current = true
              togglePlay()
            }}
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
              if (event.target === videoRef.current) dismissPress.current = event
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
        </>
      )}
    </>
  )
}
