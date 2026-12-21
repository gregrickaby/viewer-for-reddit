'use client'

import { useEffect, useRef, useState } from 'react'
import { datadogLogs } from '@datadog/browser-logs'
import type HlsType from 'hls.js'

import { VideoPlayer } from '@/components/design/video-player'

import { claimAudio, registerPlayer } from './player-registry'

/** A dropped connection gets this many `startLoad()` calls, and each good segment starts the count over. */
const MAX_NETWORK_RETRIES = 3
/** A decoder error gets this many `recoverMediaError()` calls. */
const MAX_MEDIA_RECOVERIES = 2

const NATIVE_HLS = 'application/vnd.apple.mpegurl'

export interface HlsVideoPlayerProps {
  /** A cover is over the video: nothing loads until Play. */
  gate: boolean
  /** Reddit's HLS playlist, the stream with sound. */
  hls: string
  label: string
  /** The video-only file, for a stream that fails for good. */
  mp4Fallback: string | null
  poster?: string
  preload: 'none' | 'metadata'
}

/**
 * A v.redd.it video with sound. The design player holds no source until the video nears the
 * viewport (or Play is pressed), because Chrome answers "maybe" for native HLS and then plays
 * Reddit's video-only MP4. Then hls.js, loaded on demand, plays the stream, or the browser plays
 * it natively where hls.js can't run. hls.js owns recovery: a fatal network or media error is
 * retried a few times, and then the MP4 plays.
 */
export function HlsVideoPlayer({
  gate,
  hls,
  label,
  mp4Fallback,
  poster,
  preload,
}: HlsVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [attached, setAttached] = useState(false)
  /** The address the element plays on its own, once hls.js can't: the native stream or the MP4. */
  const [fallback, setFallback] = useState<string>()
  /** A source is set, or hls.js is attached. */
  const loaded = useRef(false)
  /** Play was pressed before a source was set, and the source's load cancelled it. */
  const wantPlay = useRef(false)
  const logged = useRef(false)

  // The design player's root is the element to watch: iOS stops reporting a playing <video>.
  useEffect(() => {
    const video = videoRef.current
    const frame = video?.parentElement
    if (!video || !frame) return
    return registerPlayer(frame, {
      attach: () => {
        if (!gate) setAttached(true)
      },
      detach: () => setAttached(false),
      yieldAudio: () => video.pause(),
    })
  }, [gate])

  // Pressing Play before a source is set starts the load, and starts playing once it is there.
  useEffect(() => {
    const video = videoRef.current
    const frame = video?.parentElement
    if (!video || !frame) return
    const played = () => {
      claimAudio(frame)
      if (loaded.current) return
      wantPlay.current = true
      setAttached(true)
    }
    const paused = () => {
      wantPlay.current = false
    }
    video.addEventListener('play', played)
    video.addEventListener('pause', paused)
    return () => {
      video.removeEventListener('play', played)
      video.removeEventListener('pause', paused)
    }
  }, [])

  // Setting a source runs the element's load algorithm, which cancels a play that came first.
  function resume(video: HTMLVideoElement) {
    if (!wantPlay.current) return
    wantPlay.current = false
    void Promise.resolve(video.play()).catch(() => {})
  }

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const logOnce = (reason: string) => {
      if (logged.current) return
      logged.current = true
      // Never the address: it says which video this reader was watching.
      datadogLogs.logger.warn('[media:video_error]', { reason })
    }

    if (fallback !== undefined) {
      loaded.current = true
      resume(video)
      if (fallback !== hls || !mp4Fallback) return
      const nativeFailed = () => {
        logOnce('native HLS failed')
        setFallback(mp4Fallback)
      }
      video.addEventListener('error', nativeFailed, { once: true })
      return () => video.removeEventListener('error', nativeFailed)
    }

    if (!attached) return
    let player: HlsType | null = null
    let cancelled = false

    const giveUp = (reason: string) => {
      if (cancelled) return
      player?.destroy()
      player = null
      logOnce(reason)
      setFallback(mp4Fallback ?? hls)
    }

    import('hls.js')
      .then(({ default: Hls }) => {
        if (cancelled) return
        if (!Hls.isSupported()) {
          if (video.canPlayType(NATIVE_HLS)) setFallback(hls)
          else giveUp('no HLS support')
          return
        }
        const instance = new Hls({ capLevelToPlayerSize: true })
        player = instance
        let network = 0
        let media = 0
        instance.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return
          // startLoad() resumes a stream; with no manifest there is nothing to resume.
          const resumable = !data.details.startsWith('manifest')
          if (
            data.type === Hls.ErrorTypes.NETWORK_ERROR &&
            resumable &&
            network < MAX_NETWORK_RETRIES
          ) {
            network += 1
            instance.startLoad()
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && media < MAX_MEDIA_RECOVERIES) {
            media += 1
            instance.recoverMediaError()
          } else {
            giveUp(data.details)
          }
        })
        instance.on(Hls.Events.FRAG_LOADED, () => {
          network = 0
        })
        instance.on(Hls.Events.MANIFEST_PARSED, () => {
          // The size cap is set before this runs and the first segment is chosen after it, so the
          // stream starts at the top level the player fits. Without a cap, hls.js picks.
          if (instance.autoLevelCapping >= 0) instance.startLevel = instance.maxAutoLevel
          resume(video)
        })
        instance.loadSource(hls)
        instance.attachMedia(video)
        loaded.current = true
      })
      // An error's text can hold an address, so only the kind of failure is kept.
      .catch(() => giveUp('hls.js failed to start'))

    // Cache Components hides a page the reader leaves and runs its effects again on return:
    // each run owns one Hls instance, and the cleanup frees it.
    return () => {
      cancelled = true
      loaded.current = false
      if (player) {
        player.destroy()
        video.pause()
        video.removeAttribute('src')
        video.load()
      }
    }
  }, [attached, fallback, hls, mp4Fallback])

  return (
    <VideoPlayer
      label={label}
      noScript={
        // oxlint-disable-next-line jsx-a11y/media-has-caption -- Reddit gives its videos no captions file
        <video aria-label={label} controls playsInline poster={poster} preload="none">
          <source src={hls} type={NATIVE_HLS} />
          {mp4Fallback ? <source src={mp4Fallback} type="video/mp4" /> : null}
        </video>
      }
      ownsReload={fallback === undefined}
      poster={poster}
      preload={preload}
      src={fallback}
      videoRef={videoRef}
    />
  )
}
