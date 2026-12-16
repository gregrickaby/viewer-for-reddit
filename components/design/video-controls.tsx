import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'

import { Icon, type IconName } from '@/components/design/icon'
import { VideoSettings } from '@/components/design/video-settings'

import styles from './video-controls.module.css'

export type VideoStatus = 'playing' | 'paused' | 'ended'

/** The volume the speaker restores when someone unmutes a video whose volume was dragged to 0. */
export const RESTORED_VOLUME = 0.25

const KEY_STEP = 0.1

/** A player this wide or narrower keeps captions in the settings menu, not in the bar. */
export const NARROW_WIDTH = 400

/** A time as `m:ss`, or `h:mm:ss` from an hour up: 4 gives `0:04`, 77 gives `1:17`. */
export function formatClock(seconds: number): string {
  const whole = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const rest = String(whole % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

function spoken(seconds: number): string {
  const whole = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const parts: string[] = []
  const unit = (count: number, name: string) => `${count} ${name}${count === 1 ? '' : 's'}`
  if (whole >= 3600) parts.push(unit(Math.floor(whole / 3600), 'hour'))
  if (Math.floor((whole % 3600) / 60) > 0)
    parts.push(unit(Math.floor((whole % 3600) / 60), 'minute'))
  if (whole % 60 > 0 || whole === 0) parts.push(unit(whole % 60, 'second'))
  return parts.join(' ')
}

/** What a screen reader says for the progress bar: "4 seconds of 17 seconds". */
export function timeText(current: number, duration: number): string {
  return `${spoken(current)} of ${spoken(duration)}`
}

/** The name of the play button: it pauses a playing video, and replays one that has ended. */
export function playLabel(status: VideoStatus): string {
  return status === 'playing' ? 'Pause' : status === 'ended' ? 'Replay' : 'Play'
}

/** A video is silent when it is muted or its volume is 0. */
export function isSilent(muted: boolean, volume: number): boolean {
  return muted || volume === 0
}

/** The slider's position for a volume. The slider is quadratic: finer at the quiet end. */
export function sliderFromVolume(volume: number): number {
  return Math.sqrt(Math.min(1, Math.max(0, volume)))
}

/** The volume for a slider position. */
export function volumeFromSlider(position: number): number {
  const clamped = Math.min(1, Math.max(0, position))
  return Math.round(clamped * clamped * 10000) / 10000
}

/** The slider position after an arrow key, or `null` for any other key. */
export function volumeKeyTarget(key: string, position: number): number | null {
  const step = key === 'ArrowUp' || key === 'ArrowRight' ? KEY_STEP : -KEY_STEP
  if (!['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].includes(key)) return null
  return Math.min(1, Math.max(0, Math.round((position + step) * 100) / 100))
}

/** The button that drags a slider. A right or control click opens a menu and never releases. */
function isPrimary(event: PointerEvent): boolean {
  return event.button === 0 && !event.ctrlKey
}

const PLAY_ICON: Record<VideoStatus, IconName> = {
  playing: 'pause-filled',
  paused: 'play-filled',
  ended: 'replay',
}

interface VideoControlsProps {
  /** Captions are showing. With `onCaptionsChange` it adds the CC button, or the menu row on a narrow player. */
  captions?: boolean
  /** The new choice, from the CC button or the menu row. */
  onCaptionsChange?: (on: boolean) => void
  /** Playing, paused, or ended. An ended video shows the replay button. */
  status: VideoStatus
  /** The sound is switched off. */
  muted: boolean
  /** The volume, from 0 to 1. */
  volume: number
  /** Seconds played. */
  currentTime: number
  /** Seconds in the clip, or 0 until it is known. */
  duration: number
  /** The player fills the screen. */
  fullscreen: boolean
  /** No one has touched the player for a moment. While playing, the bar and the shade fade out. */
  idle: boolean
  /** Shows the volume pop-up. */
  volumeOpen: boolean
  /** Shows the big play button over the picture, and hides the bar, before the first play. */
  bigPlay: boolean
  /** The settings menu is open. It keeps the bar from fading. */
  settingsOpen?: boolean
  /** The playback speed. The gear and its Playback speed row show when `onSpeedChange` is given. */
  speed?: number
  /** The quality labels the stream offers, such as `720p`. The Video quality row needs these and `onQualityChange`. */
  qualities?: readonly string[]
  /** The chosen quality, or `null` for Auto. */
  quality?: string | null
  /** The new quality label, or `null` for Auto. */
  onQualityChange?: (quality: string | null) => void
  /** A press outside the open menu closed it. Called first, with the press. */
  onSettingsDismiss?: (event: globalThis.PointerEvent) => void
  /** The gear asks for the settings menu to open or close. */
  onSettingsOpenChange?: (open: boolean) => void
  /** The new playback speed. */
  onSpeedChange?: (speed: number) => void
  onFullscreenToggle: () => void
  onMuteToggle: () => void
  onPlayToggle: () => void
  /** The new position in seconds, while the bar is clicked, dragged or moved with the keyboard. */
  onSeek: (seconds: number) => void
  /** The new volume from 0 to 1. */
  onVolumeChange: (volume: number) => void
  /** The pointer is on the bar, or off it. */
  onBarHoverChange?: (over: boolean) => void
  /** A drag on the progress bar starts or ends. */
  onSeekDrag?: (active: boolean) => void
  /** A drag on the volume slider starts or ends. */
  onVolumeDrag?: (active: boolean) => void
  /** The pointer or keyboard focus asks for the volume pop-up to open or close. */
  onVolumeOpenChange?: (open: boolean) => void
}

/**
 * The controls drawn over a video: the play button, progress bar, time, the captions button, the settings gear and its
 * menu, the fullscreen button and volume. It touches no video: everything comes in as props and
 * goes out through handlers, and whether the menu is open is a prop too. The only state it holds
 * is which list the open menu is showing, and whether the player is narrow. It fills its positioned parent.
 *
 * @summary the controls bar over a video, with its big play button
 */
export function VideoControls({
  bigPlay,
  captions = false,
  currentTime,
  duration,
  fullscreen,
  idle,
  muted,
  onBarHoverChange,
  onCaptionsChange,
  onFullscreenToggle,
  onMuteToggle,
  onPlayToggle,
  onQualityChange,
  onSeek,
  onSeekDrag,
  onSettingsDismiss,
  onSettingsOpenChange,
  onSpeedChange,
  onVolumeChange,
  onVolumeDrag,
  onVolumeOpenChange,
  qualities,
  quality,
  settingsOpen = false,
  speed,
  status,
  volume,
  volumeOpen,
}: VideoControlsProps) {
  const root = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState(false)
  const captionFocus = useRef(false)
  const silent = isSilent(muted, volume)
  const faded = idle && status === 'playing' && !settingsOpen
  const known = Number.isFinite(duration) && duration > 0
  const played = known ? Math.min(1, Math.max(0, currentTime / duration)) : 0
  const position = silent ? 0 : sliderFromVolume(volume)

  // The CC button and the menu row never show together, so the width decides in script, not CSS.
  useLayoutEffect(() => {
    const element = root.current
    if (!element) return
    const measure = () => {
      const width = element.getBoundingClientRect().width
      setNarrow(width > 0 && width <= NARROW_WIDTH)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // The CC button goes when the player turns narrow or the captions go. If it had focus, the gear,
  // which then holds the row, takes it, so focus doesn't fall to the page.
  useLayoutEffect(() => {
    if (!captionFocus.current) return
    captionFocus.current = false
    if (document.activeElement && document.activeElement !== document.body) return
    root.current?.querySelector<HTMLElement>('[data-settings]')?.focus()
  })

  // A hidden Activity drops the button without detaching its ref, which would leave the flag set
  // for the next show. A passive cleanup runs after the ref's own and clears it.
  useEffect(
    () => () => {
      captionFocus.current = false
    },
    [],
  )

  function volumeKey(event: KeyboardEvent<HTMLInputElement>) {
    const target = volumeKeyTarget(event.key, position)
    if (target === null) return
    event.preventDefault()
    onVolumeChange(volumeFromSlider(target))
  }

  return (
    <div className={styles.root} data-controls data-faded={faded} data-status={status} ref={root}>
      {bigPlay ? (
        <button aria-label="Play" className={styles.bigPlay} onClick={onPlayToggle} type="button">
          <Icon name="play-filled" size={32} />
        </button>
      ) : (
        <>
          <div className={`${styles.scrim} ${styles.fading}`} />
          <div
            className={styles.bar}
            onPointerEnter={(event) => {
              if (event.pointerType !== 'touch') onBarHoverChange?.(true)
            }}
            onPointerLeave={(event) => {
              if (event.pointerType !== 'touch') onBarHoverChange?.(false)
            }}
            onPointerMove={(event) => {
              if (event.pointerType !== 'touch') onBarHoverChange?.(true)
            }}
          >
            <div className={`${styles.group} ${styles.fading}`}>
              <button
                aria-label={playLabel(status)}
                className={styles.button}
                data-play
                onClick={onPlayToggle}
                type="button"
              >
                <Icon name={PLAY_ICON[status]} size={20} />
              </button>
              <input
                aria-label="Seek"
                aria-valuetext={timeText(currentTime, duration)}
                className={`${styles.slider} ${styles.progress}`}
                disabled={!known}
                max={known ? duration : 1}
                min={0}
                onChange={(event) => onSeek(Number(event.currentTarget.value))}
                onPointerCancel={() => onSeekDrag?.(false)}
                onPointerDown={(event) => {
                  if (isPrimary(event)) onSeekDrag?.(true)
                }}
                onPointerUp={() => onSeekDrag?.(false)}
                step="any"
                style={{ '--fill': played } as CSSProperties}
                type="range"
                value={known ? Math.min(currentTime, duration) : 0}
              />
              <span className={styles.time}>
                {formatClock(currentTime)}
                <span className={styles.duration}> / {formatClock(duration)}</span>
              </span>
              {onCaptionsChange && !narrow ? (
                <button
                  aria-label="Captions"
                  aria-pressed={captions}
                  className={styles.button}
                  onClick={() => onCaptionsChange(!captions)}
                  ref={(node) => {
                    captionFocus.current = false
                    // Runs as the button leaves the page, while it still has focus to report.
                    return () => {
                      captionFocus.current = !!node && document.activeElement === node
                    }
                  }}
                  type="button"
                >
                  <Icon name={captions ? 'captions-filled' : 'captions'} size={20} />
                </button>
              ) : null}
              <VideoSettings
                captions={onCaptionsChange && narrow ? captions : undefined}
                onCaptionsChange={onCaptionsChange}
                onDismiss={onSettingsDismiss}
                onOpenChange={(open) => onSettingsOpenChange?.(open)}
                onQualityChange={onQualityChange}
                onSpeedChange={onSpeedChange}
                open={settingsOpen}
                qualities={qualities}
                quality={quality}
                speed={speed}
              />
              <button
                aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className={styles.button}
                onClick={onFullscreenToggle}
                type="button"
              >
                <Icon name={fullscreen ? 'collapse' : 'expand'} size={20} />
              </button>
            </div>
            <div
              className={styles.volume}
              data-open={volumeOpen}
              onPointerEnter={(event) => {
                if (event.pointerType !== 'touch') onVolumeOpenChange?.(true)
              }}
              onPointerLeave={(event) => {
                if (event.pointerType !== 'touch') onVolumeOpenChange?.(false)
              }}
            >
              <button
                aria-label={silent ? 'Unmute' : 'Mute'}
                className={styles.button}
                onClick={onMuteToggle}
                type="button"
              >
                <Icon name={silent ? 'volume-off-filled' : 'volume-filled'} size={20} />
              </button>
              <div className={styles.popup}>
                <div className={styles.popupSlider}>
                  <input
                    aria-label="Volume"
                    aria-orientation="vertical"
                    aria-valuetext={silent ? 'Muted' : `${Math.round(volume * 100)} percent`}
                    className={`${styles.slider} ${styles.volumeSlider}`}
                    max={1}
                    min={0}
                    onChange={(event) =>
                      onVolumeChange(volumeFromSlider(Number(event.currentTarget.value)))
                    }
                    onKeyDown={volumeKey}
                    onPointerCancel={() => onVolumeDrag?.(false)}
                    onPointerDown={(event) => {
                      if (isPrimary(event)) onVolumeDrag?.(true)
                    }}
                    onPointerUp={() => onVolumeDrag?.(false)}
                    step="any"
                    style={{ '--fill': position } as CSSProperties}
                    type="range"
                    value={position}
                  />
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
