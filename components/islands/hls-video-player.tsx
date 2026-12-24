'use client'

import { useEffect, useRef, useState } from 'react'

import { lazyPart, useLazyPart } from '@/components/design/media/lazy-part'
import { VideoPlayer } from '@/components/design/media/video-player'

import type { Stream } from './hls-stream'

const NATIVE_HLS = 'application/vnd.apple.mpegurl'

const engine = lazyPart(async () => (await import('./hls-engine')).HlsEngine)

/** Loads the half that plays the stream. */
export const loadHlsEngine = engine.load

interface HlsVideoPlayerProps {
  /** A cover is over the video: nothing loads until Play. */
  gate: boolean
  /** Reddit's `has_audio`. Only `false` says the video has no sound. */
  hasAudio?: boolean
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
 * it natively where hls.js can't run. A dropped connection is retried, then the MP4 plays from
 * the same place, and the stream comes back once the connection does.
 */
export function HlsVideoPlayer({
  gate,
  hasAudio,
  hls,
  label,
  mp4Fallback,
  poster,
  preload,
}: HlsVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  /** The address the element plays on its own, once hls.js can't: the native stream or the MP4. */
  const [fallback, setFallback] = useState<string>()
  const [retry, setRetry] = useState<() => void>()
  const [qualities, setQualities] = useState<string[]>([])
  const [quality, setQuality] = useState<string | null>(null)
  const chosen = useRef<string | null>(null)
  const moved = useRef<((seconds: number) => void) | null>(null)
  const stream = useRef<Stream>(null)
  const [Engine, failed] = useLazyPart(engine, videoRef)
  // Without the engine there is no stream: the MP4 plays, or the player says it can't. An engine
  // fetched later takes the stream back.
  const stranded = failed && !Engine
  if (stranded && mp4Fallback && fallback === undefined) setFallback(mp4Fallback)

  // A press made while the engine was still being fetched waits for the MP4.
  const pressed = useRef(false)
  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const note = (event: Event) => {
      // Once there is a source, the element holds the press itself.
      pressed.current = event.type === 'play' && !video.getAttribute('src')
    }
    // A row or gate that closes around the video sends it no `pause`.
    const closed = ({ target }: Event) => {
      if (target instanceof HTMLDetailsElement && !target.open && target.contains(video)) {
        pressed.current = false
      }
    }
    video.addEventListener('play', note)
    video.addEventListener('pause', note)
    document.addEventListener('toggle', closed, true)
    return () => {
      pressed.current = false
      document.removeEventListener('toggle', closed, true)
      video.removeEventListener('play', note)
      video.removeEventListener('pause', note)
    }
  }, [])
  useEffect(() => {
    if (!stranded || fallback === undefined || !pressed.current) return
    pressed.current = false
    void Promise.resolve(videoRef.current?.play()).catch(() => {})
  }, [stranded, fallback])

  // Reddit's MP4 is video only. A native stream has the sound.
  const noAudio = hasAudio === false || (fallback !== undefined && fallback === mp4Fallback)

  function chooseQuality(next: string | null) {
    chosen.current = next
    setQuality(next)
    stream.current?.setQuality(next)
  }

  // The reader asked, so it plays: the engine picks up a play that came before it.
  function fetchAgain() {
    void Promise.resolve(videoRef.current?.play()).catch(() => {})
    void engine.load().catch(() => {})
  }

  return (
    <>
      <VideoPlayer
        label={label}
        noAudio={noAudio}
        noScript={
          // oxlint-disable-next-line jsx-a11y/media-has-caption -- Reddit gives its videos no captions file
          <video aria-label={label} controls playsInline poster={poster} preload="none">
            <source src={hls} type={NATIVE_HLS} />
            {mp4Fallback ? <source src={mp4Fallback} type="video/mp4" /> : null}
          </video>
        }
        onMove={(seconds) => moved.current?.(seconds)}
        onQualityChange={chooseQuality}
        onRetry={stranded && !mp4Fallback ? fetchAgain : retry}
        ownsReload={fallback === undefined}
        poster={poster}
        preload={preload}
        qualities={qualities.length > 1 ? qualities : undefined}
        quality={quality}
        src={fallback}
        unavailable={stranded && !mp4Fallback}
        videoRef={videoRef}
      />
      {Engine ? (
        // oxlint-disable-next-line react/static-components -- a module's export, the same on every render
        <Engine
          chosenRef={chosen}
          fallback={fallback}
          gate={gate}
          hls={hls}
          movedRef={moved}
          mp4Fallback={mp4Fallback}
          onQualities={setQualities}
          onRetryChange={setRetry}
          setFallback={setFallback}
          silent={failed && fallback !== undefined}
          streamRef={stream}
          videoRef={videoRef}
        />
      ) : null}
    </>
  )
}
