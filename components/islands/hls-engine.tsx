'use client'

import { use, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { datadogLogs } from '@datadog/browser-logs'

import { startingVolumes } from '@/components/design/media/restored-volume'

import type { Stream } from './hls-stream'
import { claimAudio, registerPlayer } from './player-registry'
import { InPost, isPostOpen, useUnderPost } from './post-open'
import {
  addPlaceReader,
  heldStamp,
  placeStamp,
  savePlace,
  startsUntouched,
  takePlace,
  type VideoPlace,
} from './video-place'

const NATIVE_HLS = 'application/vnd.apple.mpegurl'

/** After a lost stream, a press on Play this long afterwards tries it again. */
const REBUILD_AFTER_MS = 30_000

interface HlsEngineProps {
  chosenRef: RefObject<string | null>
  fallback: string | undefined
  gate: boolean
  hls: string
  movedRef: RefObject<((seconds: number) => void) | null>
  mp4Fallback: string | null
  onQualities: (labels: string[]) => void
  /** Takes a state updater: the retry to offer, or none. */
  onRetryChange: (retry: (() => () => void) | undefined) => void
  setFallback: (src: string | undefined) => void
  /** The element was left on the MP4, which has no sound, because this half couldn't load. */
  silent: boolean
  streamRef: RefObject<Stream | null>
  videoRef: RefObject<HTMLVideoElement | null>
}

/**
 * What `HlsVideoPlayer` does with its video, loaded after the page: it attaches and unloads the
 * source, pauses a player out of reach and brings a lost stream back. It draws nothing.
 */
export function HlsEngine({
  chosenRef,
  fallback,
  gate,
  hls,
  movedRef,
  mp4Fallback,
  onQualities,
  onRetryChange,
  setFallback,
  silent,
  streamRef,
  videoRef,
}: HlsEngineProps) {
  const [attached, setAttached] = useState(false)
  /** When a connection problem cost us the stream, so it is worth trying again. */
  const [lostAt, setLostAt] = useState<number>()
  /** A source is set, or hls.js is attached. */
  const loaded = useRef(false)
  /** Play was pressed before a source was set, and the source's load cancelled it. */
  const wantPlay = useRef(false)
  /** Where the clip was, and whether it played, when its source was swapped. */
  const kept = useRef<{ time: number; playing: boolean }>(null)
  /** Where the clip is to start, until it moves on its own: the element forgets when unloaded. */
  const resumeAt = useRef(0)
  const logged = useRef(false)
  const handed = useRef(false)
  /** A post's player took a place to start from. */
  const took = useRef(false)
  /** When a post covered this page, until this video has taken what was written since. */
  const covered = useRef<number>(null)
  /** Nobody had touched it as a post covered it, so it can say so while covered. */
  const vouches = useRef<boolean>(null)
  const inPost = use(InPost)
  const underPost = useUnderPost()

  /** Pauses, and cancels a play that is waiting for a source. */
  function stop() {
    wantPlay.current = false
    if (kept.current) kept.current.playing = false
    videoRef.current?.pause()
  }

  // The controls report moves the element cannot, such as one back to 0:00 when it has no data.
  useEffect(() => {
    movedRef.current = (seconds) => {
      resumeAt.current = seconds
      if (kept.current) kept.current.time = seconds
      streamRef.current?.restartAt(seconds)
    }
    return () => {
      movedRef.current = null
    }
  }, [movedRef, streamRef])

  // The design player's root is the element to watch: iOS stops reporting a playing <video>.
  useEffect(() => {
    const video = videoRef.current
    const frame = video?.parentElement
    if (!video || !frame) return
    return registerPlayer(frame, {
      attach: () => {
        if (!gate) setAttached(true)
      },
      // Unloaded to make room: it comes back where it was, paused.
      detach: () => {
        if (streamRef.current) {
          // An ended video comes back at the start. A position not applied yet still counts.
          resumeAt.current = video.ended ? 0 : spot(video)
          kept.current = { time: resumeAt.current, playing: false }
        }
        setAttached(false)
      },
      hidden: stop,
      playing: () => !video.paused,
      yieldAudio: () => video.pause(),
    })
    // `stop` and `spot` read refs only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [gate])

  /** Where the clip is, or is about to be. */
  function spot(video: HTMLVideoElement) {
    // A place still waiting to be put back counts first. A loaded source knows where it is.
    return (
      kept.current?.time ||
      (video.readyState > 0 ? video.currentTime : video.currentTime || resumeAt.current)
    )
  }

  /** Playing, or waiting for a source to play. */
  function goingToPlay(video: HTMLVideoElement) {
    // A rebuild that never started leaves the element paused.
    return !!kept.current?.playing || !video.paused || wantPlay.current
  }

  function placeOf(video: HTMLVideoElement): VideoPlace {
    return {
      time: video.ended ? 0 : spot(video),
      playing: !video.ended && goingToPlay(video),
      volume: video.volume,
      muted: video.muted,
      rate: video.playbackRate,
    }
  }

  function setSound(video: HTMLVideoElement, { muted, rate, volume }: VideoPlace) {
    video.volume = volume
    video.muted = muted
    // The default too: loading a source puts the speed back to it.
    video.defaultPlaybackRate = rate
    video.playbackRate = rate
  }

  /** Nobody has played, moved or changed it: it has nothing to hand on. */
  function isUntouched(video: HTMLVideoElement, place: VideoPlace) {
    return (
      !video.ended &&
      !place.playing &&
      place.time === 0 &&
      place.volume === startingVolumes.get(video) &&
      !place.muted &&
      place.rate === 1
    )
  }

  // A feed's player says where it stands as a post opens over its page. A layout effect, so a
  // page being hidden stops answering before the page shown in its place counts its post.
  useLayoutEffect(() => {
    const video = videoRef.current
    if (inPost || !video) return
    // First drawn under a post: it can say so where the video already counts as untouched there.
    vouches.current ??= isPostOpen() && startsUntouched(hls)
    const read = (opening?: boolean) => {
      const place = placeOf(video)
      const untouched = isUntouched(video, place)
      // Out of reach since a post covered it, so it can't have moved. One untouched then still
      // starts a post at 0:00, unless a spot was written after it was covered.
      if (covered.current !== null) {
        return vouches.current && untouched && heldStamp(hls) <= covered.current ? null : undefined
      }
      if (opening) vouches.current = untouched
      return untouched ? null : place
    }
    return addPlaceReader(hls, read, covered.current !== null)
    // `placeOf` reads refs only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [hls, inPost])

  // The post's player takes up where the feed's was. Before the effects that load a source.
  useEffect(() => {
    const video = videoRef.current
    if (!inPost || !video || handed.current) return
    handed.current = true
    const place = takePlace(hls)
    if (!place) return
    took.current = true
    setSound(video, place)
    resumeAt.current = place.time
    kept.current = { time: place.time, playing: place.playing && !gate }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [hls, inPost])

  // And hands its place back as it goes. A layout effect, so the source is still there to read.
  useLayoutEffect(() => {
    const video = videoRef.current
    if (!inPost || !video) return
    return () => {
      const place = placeOf(video)
      // Saving an untouched start would take the spot another copy of this video left.
      if (!took.current && isUntouched(video, place)) return
      savePlace(hls, { ...place, playing: false })
      // A page that is only hidden comes back to this player, its source unloaded.
      resumeAt.current = place.time
    }
    // `placeOf` reads refs only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [hls, inPost])

  // A post opened over the page leaves this video in place, out of reach. Once it closes, the
  // video moves to the spot reached in the post, paused.
  useEffect(() => {
    if (underPost) {
      covered.current ??= placeStamp()
      stop()
      return
    }
    // A page shown again can render once before its post counts itself.
    const since = covered.current
    if (since === null || isPostOpen()) return
    covered.current = null
    const video = videoRef.current
    const place = takePlace(hls, since)
    if (!video || !place) return
    setSound(video, place)
    resumeAt.current = place.time
    // A source not played yet has no data, and takes the place as where to start.
    if (loaded.current) {
      kept.current = null
      video.currentTime = place.time
    } else {
      kept.current = { time: place.time, playing: false }
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [underPost])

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
      if (kept.current) kept.current.playing = false
    }
    video.addEventListener('play', played)
    video.addEventListener('pause', paused)
    // Pressed before this loaded.
    if (!video.paused) played()
    return () => {
      video.removeEventListener('play', played)
      video.removeEventListener('pause', paused)
    }
  }, [videoRef])

  // Setting a source runs the element's load algorithm, which cancels a play that came first.
  function resume(video: HTMLVideoElement) {
    const before = kept.current
    kept.current = null
    if (before && before.time > 0) video.currentTime = resumeAt.current = before.time
    if (!wantPlay.current && !before?.playing) return
    wantPlay.current = false
    void Promise.resolve(video.play()).catch(() => {})
  }

  function keep(video: HTMLVideoElement) {
    // 0:00 too: a later `spot` reads an older `resumeAt` where the kept time is 0.
    const time = spot(video)
    resumeAt.current = time
    kept.current = { time, playing: goingToPlay(video) }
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
      if (fallback !== hls) return
      const nativeFailed = () => {
        if (mp4Fallback) logOnce('native HLS failed')
        keep(video)
        setLostAt(Date.now())
        if (mp4Fallback) setFallback(mp4Fallback)
      }
      video.addEventListener('error', nativeFailed, { once: true })
      return () => video.removeEventListener('error', nativeFailed)
    }

    if (!attached) return
    let cancelled = false

    const giveUp = (reason: string, network: boolean) => {
      if (cancelled) return
      keep(video)
      streamRef.current?.destroy()
      streamRef.current = null
      logOnce(reason)
      if (network) setLostAt(Date.now())
      setFallback(mp4Fallback ?? hls)
    }

    import('./hls-stream')
      .then(({ attachStream }) => {
        if (cancelled) return
        streamRef.current = attachStream(video, hls, {
          onFail: giveUp,
          onNative: () => {
            // The one place that asks the browser for its own HLS, where hls.js can't run.
            if (video.canPlayType(NATIVE_HLS)) setFallback(hls)
            else giveUp('no HLS support', false)
          },
          onQualities,
          onReady: () => resume(video),
          position: () => kept.current?.time ?? (video.currentTime || resumeAt.current),
          quality: chosenRef.current,
          wanted: () => wantPlay.current || !!kept.current?.playing,
        })
        if (streamRef.current) loaded.current = true
      })
      // An error's text can hold an address, so only the kind of failure is kept.
      .catch(() => giveUp('hls.js failed to start', true))

    // Cache Components hides a page the reader leaves and runs its effects again on return:
    // each run owns one stream, and the cleanup frees it.
    return () => {
      cancelled = true
      loaded.current = false
      onQualities([])
      if (streamRef.current) {
        streamRef.current.destroy()
        streamRef.current = null
        video.pause()
        video.removeAttribute('src')
        video.load()
      }
    }
    // `resume` and `keep` read refs only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [attached, fallback, hls, mp4Fallback])

  function rebuild(video: HTMLVideoElement) {
    keep(video)
    loaded.current = false
    setLostAt(undefined)
    setFallback(undefined)
    setAttached(true)
  }

  // Now that this half is here, the stream takes over from the silent MP4, as after a lost one.
  const onSilentMp4 = useRef(silent)
  useEffect(() => {
    const video = videoRef.current
    if (!video || !onSilentMp4.current) return
    const swap = (playing: boolean) => {
      onSilentMp4.current = false
      keep(video)
      kept.current!.playing = playing
      loaded.current = false
      video.removeAttribute('src')
      video.load()
      setFallback(undefined)
      if (playing) setAttached(true)
    }
    if (video.paused) return swap(false)
    // Paused first, so the new source's load has no play to cancel and no late `pause` to send.
    const swapPlaying = () => swap(true)
    video.addEventListener('pause', swapPlaying, { once: true })
    video.pause()
    return () => video.removeEventListener('pause', swapPlaying)
    // `keep` reads refs only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The message's "Try again": the reader asked, so it plays once it is back.
  useEffect(() => {
    onRetryChange(
      lostAt === undefined
        ? undefined
        : () => () => {
            const video = videoRef.current
            if (!video) return
            wantPlay.current = true
            rebuild(video)
          },
    )
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [lostAt])

  // A browser in a dead zone may never say it went offline, so a later press tries again too.
  useEffect(() => {
    const video = videoRef.current
    if (!video || lostAt === undefined) return
    const again = () => rebuild(video)
    const pressed = () => {
      if (navigator.onLine && Date.now() - lostAt >= REBUILD_AFTER_MS) again()
    }
    window.addEventListener('online', again)
    video.addEventListener('play', pressed)
    return () => {
      window.removeEventListener('online', again)
      video.removeEventListener('play', pressed)
    }
    // `rebuild` reads refs and stable setters only.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [lostAt])

  return null
}
