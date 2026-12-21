'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'

/** `MediaError.MEDIA_ERR_NETWORK`: the connection dropped while the video was loading. */
const MEDIA_ERR_NETWORK = 2
/** A dropped connection gets this many reloads, each after the wait at the same place in the list. */
const MAX_TRIES = 5
const WAITS_MS = [0, 500, 1000, 2000, 4000]
/** `HTMLMediaElement.HAVE_METADATA`. */
const HAVE_METADATA = 1
/** `HTMLMediaElement.NETWORK_NO_SOURCE`: no source was found, or the one found failed. */
const NETWORK_NO_SOURCE = 3

/** Why the clip stopped for good: the connection failed, or the file is one the browser can't play. */
export type VideoFailure = 'network' | 'unplayable'

/**
 * Where recovery stands. `waiting` is the pause before a reload, `loading` the reload itself
 * until the clip is back, and `failed` the message, which still listens for the connection.
 */
export type RecoveryPhase = 'idle' | 'waiting' | 'loading' | 'failed'

/** What the viewer wants from the clip while it reloads: where to be, and whether to play. */
export interface Intent {
  playing: boolean
  time: number
}

interface Options {
  /** Called after the viewer's intent changes, so the controls can show it. */
  onChange: () => void
  /** Called as the message goes up, after the clip is paused, for the player to reset its controls. */
  onFail: () => void
  /** The owner loads the source itself (hls.js), so a reload from here would tear it down: errors are left to the owner. */
  ownsReload?: boolean
  src?: string
  video: RefObject<HTMLVideoElement | null>
}

/** How far the clip had got: the later of the position and the end of what was buffered there. */
function reachOf(element: HTMLVideoElement): number {
  const now = element.currentTime
  const ranges = element.buffered
  let reach = now
  for (let index = 0; ranges && index < ranges.length; index++) {
    if (ranges.start(index) <= now + 0.5) reach = Math.max(reach, ranges.end(index))
  }
  return reach
}

function moveTo(element: HTMLVideoElement, time: number) {
  element.currentTime = time
}

function setPreload(element: HTMLVideoElement, value: string) {
  element.preload = value as typeof element.preload
}

function failureOf(element: HTMLVideoElement): VideoFailure {
  return element.error?.code === MEDIA_ERR_NETWORK ? 'network' : 'unplayable'
}

/**
 * Brings a clip back after its connection drops: it loads the source again, waiting a little
 * longer each time, and puts the position and the play state back. While it runs, `intent`
 * holds what the viewer asks for, and the controls show it in place of the element.
 */
export function useVideoRecovery({ onChange, onFail, ownsReload = false, src, video }: Options) {
  const [failure, setFailure] = useState<VideoFailure | null>(null)
  const [lastSrc, setLastSrc] = useState(src)
  const phase = useRef<RecoveryPhase>('idle')
  const intent = useRef<Intent>({ playing: false, time: 0 })
  const tries = useRef(0)
  /** How far the clip had got when it dropped. Tries start over once it gets past. */
  const failedAt = useRef(0)
  /** Counts loads, so a promise from an earlier one is told apart from the current one's. */
  const load = useRef(0)
  /** The next `loadstart` is the one our own `load()` makes. */
  const ownLoad = useRef(false)
  const kind = useRef<VideoFailure | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const online = useRef<(() => void) | null>(null)
  const seenSrc = useRef(src)
  /** Where the viewer last sent the clip, until the browser confirms it. A drop can undo the seek. */
  const target = useRef<number | null>(null)
  /** The `preload` the owner chose, while a reload borrows `metadata` to fetch the length. */
  const preload = useRef<string | null>(null)
  /** Read by listeners that outlive a render. */
  const owned = useRef(ownsReload)
  useEffect(() => {
    owned.current = ownsReload
  }, [ownsReload])

  if (lastSrc !== src) {
    setLastSrc(src)
    setFailure(null)
  }

  function stop() {
    clearTimeout(timer.current)
    timer.current = undefined
    if (online.current) window.removeEventListener('online', online.current)
    online.current = null
  }

  function restorePreload() {
    const element = video.current
    if (element && preload.current !== null) setPreload(element, preload.current)
    preload.current = null
  }

  function cancel() {
    stop()
    restorePreload()
    target.current = null
    phase.current = 'idle'
    tries.current = 0
    ownLoad.current = false
    kind.current = null
    load.current += 1
    setFailure(null)
  }

  function listen(run: () => void) {
    stop()
    const listener = () => {
      online.current = null
      run()
    }
    online.current = listener
    window.addEventListener('online', listener, { once: true })
  }

  function reload() {
    const element = video.current
    timer.current = undefined
    if (!element) return
    tries.current += 1
    phase.current = 'loading'
    ownLoad.current = true
    load.current += 1
    // A clip that waits for a play would never fetch its length again.
    if (element.preload === 'none' && preload.current === null) {
      preload.current = element.preload
      setPreload(element, 'metadata')
    }
    element.load()
  }

  // Each try waits a little longer than the last, and none is spent while the browser is offline.
  function retry() {
    stop()
    if (tries.current >= MAX_TRIES) {
      fail('network')
      return
    }
    phase.current = 'waiting'
    const wait = () => {
      timer.current = setTimeout(reload, WAITS_MS[tries.current] ?? 0)
    }
    if (navigator.onLine === false) listen(wait)
    else wait()
  }

  function fail(next: VideoFailure) {
    const element = video.current
    if (!element) return
    stop()
    restorePreload()
    phase.current = 'failed'
    kind.current = next
    element.pause()
    onChange()
    onFail()
    setFailure(next)
    // Once the connection is back, one more try, each time it comes back.
    if (next === 'network') listen(retryAfterMessage)
  }

  function retryAfterMessage() {
    tries.current = MAX_TRIES
    reload()
  }

  function settle() {
    restorePreload()
    phase.current = 'idle'
    ownLoad.current = false
    kind.current = null
    setFailure(null)
    onChange()
  }

  function onError() {
    const element = video.current
    if (!element || owned.current) return
    // Any failure while reloading, whatever its code, is another try.
    if (phase.current === 'waiting' || phase.current === 'loading') {
      retry()
    } else if (phase.current === 'idle' && element.error?.code === MEDIA_ERR_NETWORK) {
      const here = reachOf(element)
      failedAt.current = tries.current > 0 ? Math.max(failedAt.current, here) : here
      intent.current = {
        playing: !element.paused && !element.ended,
        time: target.current ?? element.currentTime,
      }
      retry()
      // The controls and the spinner now follow the intent.
      onChange()
    } else {
      fail(failureOf(element))
    }
  }

  // The clip is back: the position and the play state come back with it.
  function onLoadedMetadata() {
    const element = video.current
    if (!element) return
    if (phase.current === 'failed') {
      cancel()
      return
    }
    if (phase.current === 'idle') return
    stop()
    target.current = null
    kind.current = null
    setFailure(null)
    const id = load.current
    if (intent.current.time > 0) place(intent.current.time)
    if (!intent.current.playing) {
      settle()
      return
    }
    phase.current = 'loading'
    Promise.resolve(element.play()).catch((error: unknown) => {
      // A drop, or a reload, interrupts the play() of the load before it: that is not a refusal.
      if (id !== load.current || phase.current !== 'loading') return
      if (error instanceof DOMException && error.name === 'AbortError') return
      intent.current.playing = false
      settle()
    })
  }

  function onPlaying() {
    if (phase.current !== 'loading') return
    const pause = !intent.current.playing
    settle()
    if (pause) video.current?.pause()
  }

  // Someone else paused the clip while it reloads: it stays paused where it is. A browser that
  // pauses a clip as it fails does so with the error still set.
  function onPause() {
    const element = video.current
    if (!element || element.error) return
    if (phase.current !== 'waiting' && phase.current !== 'loading') return
    intent.current.playing = false
    if (phase.current === 'loading' && element.readyState >= HAVE_METADATA) settle()
  }

  function onSeeked() {
    target.current = null
  }

  /** The loads that are ours go by; any other load takes over, and recovery ends. */
  function onLoadStart() {
    if (ownLoad.current) {
      ownLoad.current = false
      return
    }
    const was = phase.current
    cancel()
    if (was !== 'idle') onChange()
  }

  // Once playback gets past where the clip dropped, the next drop starts with a fresh count.
  function onProgress() {
    const element = video.current
    if (phase.current !== 'idle' || tries.current === 0 || !element) return
    if (element.currentTime > failedAt.current) tries.current = 0
  }

  function setPlaying(playing: boolean) {
    intent.current.playing = playing
    onChange()
  }

  /** Moves the clip, and remembers where, so a drop before the browser confirms it keeps the seek. */
  function place(time: number) {
    const element = video.current
    if (!element) return
    // WebKit takes a second seek to the place it is already seeking to as a new one that starts
    // from the last place it settled, and ends there.
    if (target.current === time && element.seeking) return
    target.current = time
    moveTo(element, time)
  }

  /** The viewer moves the clip while it reloads. A seek to the end of a clip that does not loop leaves it paused there. */
  function seek(time: number, atEnd = false) {
    const element = video.current
    intent.current.time = time
    if (atEnd) intent.current.playing = false
    // With the length known the element can take the seek now, which a later restore would not repeat.
    if (element && phase.current === 'loading' && element.readyState >= HAVE_METADATA) place(time)
    onChange()
  }

  // A new source starts clean.
  useEffect(() => {
    if (seenSrc.current === src) return
    seenSrc.current = src
    cancel()
    onChange()
    // oxlint-disable-next-line react/exhaustive-deps
  }, [src])

  useEffect(() => {
    const element = video.current
    if (!element) return
    // A source that fails reports the error on the `<source>`, which doesn't bubble: capture it.
    // Only the video itself or its last `<source>` failing means no source is left. An earlier
    // `<source>` has a fallback, and a caption `<track>` is not the picture.
    const listener = (event: Event) => {
      const sources = element.querySelectorAll('source')
      if (event.target !== element && event.target !== sources[sources.length - 1]) return
      onError()
    }
    element.addEventListener('error', listener, true)
    // A page that was hidden carries on from where it stopped, whatever its load did meanwhile.
    ownLoad.current = false
    if (phase.current === 'waiting') {
      retry()
    } else if (phase.current === 'loading') {
      if (element.error || element.networkState === NETWORK_NO_SOURCE) retry()
      else if (element.readyState >= HAVE_METADATA) onLoadedMetadata()
    } else if (phase.current === 'failed') {
      if (kind.current === 'network') listen(retryAfterMessage)
    } else if (element.error) {
      // The error came before this listener did: before hydration, or while the page was hidden.
      onError()
    }
    return () => {
      element.removeEventListener('error', listener, true)
      stop()
      // Like any clip that is hidden, it comes back paused.
      intent.current.playing = false
    }
    // The handlers read refs and stable setters only, so the first render's copies are current.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [])

  return {
    /** The clip is reloading: the controls show the viewer's intent, not the element. */
    active: () => phase.current === 'waiting' || phase.current === 'loading',
    failure,
    intent,
    onLoadedMetadata,
    onLoadStart,
    onPause,
    onPlaying,
    onProgress,
    onSeeked,
    place,
    seek,
    setPlaying,
  }
}
