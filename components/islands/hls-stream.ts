import Hls from 'hls.js'

/*
 * The hls.js half of `HlsVideoPlayer`, loaded only once a video is near or pressed.
 */

/** The waits before each new try after a dropped connection. A good segment starts the count over. */
const RETRY_DELAYS = [1000, 3000, 9000]
/** A decoder error gets this many `recoverMediaError()` calls. */
const MAX_MEDIA_RECOVERIES = 2

interface StreamOptions {
  /** The playlist is read: a play that was waiting can start. */
  onReady: () => void
  /** The stream is lost for good. `network` says a better connection may bring it back. */
  onFail: (reason: string, network: boolean) => void
  /** hls.js can't run here: the owner asks the browser to play the playlist itself. */
  onNative: () => void
  /** The qualities on offer, such as `720p`. */
  onQualities: (labels: string[]) => void
  /** Where to pick the clip up, in seconds. */
  position: () => number
  /** The reader's chosen quality, or `null` for Auto. */
  quality: string | null
  /** Play is already waiting for the stream. */
  wanted: () => boolean
}

export interface Stream {
  destroy: () => void
  /** Moves a load that has no data yet, which the element's own `currentTime` can't. */
  restartAt: (seconds: number) => void
  setQuality: (label: string | null) => void
}

/** Attaches hls.js to `video`. Nothing but the playlist is downloaded before the first play. */
export function attachStream(video: HTMLVideoElement, src: string, options: StreamOptions) {
  if (!Hls.isSupported()) {
    options.onNative()
    return null
  }
  const instance = new Hls({ autoStartLoad: false, capLevelToPlayerSize: true })
  let parsed = false
  let started = false
  let network = 0
  let media = 0
  let cancelRetry: (() => void) | undefined

  const levelOf = (label: string) =>
    instance.levels.map((level) => `${level.height}p`).lastIndexOf(label)

  function start() {
    if (!parsed || started) return
    started = true
    const at = options.position()
    instance.startLoad(at > 0 ? at : -1)
  }

  /** Runs `run` after `delay`, or as soon as the browser is back online. */
  function later(run: () => void, delay?: number) {
    const go = () => {
      cancelRetry?.()
      run()
    }
    const timer = delay === undefined ? undefined : setTimeout(go, delay)
    window.addEventListener('online', go)
    cancelRetry = () => {
      clearTimeout(timer)
      window.removeEventListener('online', go)
      cancelRetry = undefined
    }
  }

  instance.on(Hls.Events.ERROR, (_event, data) => {
    if (!data.fatal) return
    if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
      if (cancelRetry) return
      // startLoad() resumes a stream; with no manifest there is only the address to load again.
      const resumable = !data.details.startsWith('manifest')
      const reload = () => (resumable ? instance.startLoad() : instance.loadSource(src))
      if (!navigator.onLine) later(reload)
      else if (resumable && network < RETRY_DELAYS.length) later(reload, RETRY_DELAYS[network++])
      else options.onFail(data.details, true)
    } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && media < MAX_MEDIA_RECOVERIES) {
      media += 1
      instance.recoverMediaError()
    } else {
      options.onFail(data.details, false)
    }
  })
  instance.on(Hls.Events.FRAG_LOADED, () => {
    network = 0
  })
  instance.on(Hls.Events.MANIFEST_PARSED, () => {
    parsed = true
    const heights = instance.levels.map((level) => level.height).filter((height) => height > 0)
    options.onQualities([...new Set(heights)].map((height) => `${height}p`))
    const chosen = options.quality === null ? -1 : levelOf(options.quality)
    // The size cap is set before this runs and the first segment is chosen after it, so the
    // stream starts at the top level the player fits. Without a cap, hls.js picks.
    if (chosen >= 0) instance.startLevel = instance.nextLevel = chosen
    else if (instance.autoLevelCapping >= 0) instance.startLevel = instance.maxAutoLevel
    if (options.wanted() || !video.paused) start()
    options.onReady()
  })
  video.addEventListener('play', start)
  instance.loadSource(src)
  instance.attachMedia(video)

  return {
    destroy() {
      cancelRetry?.()
      video.removeEventListener('play', start)
      instance.destroy()
    },
    restartAt(seconds: number) {
      // 0 as it is: -1 would let hls.js go back to where it last was.
      if (started && video.readyState === 0) instance.startLoad(seconds)
    },
    setQuality(label: string | null) {
      instance.nextLevel = label === null ? -1 : levelOf(label)
    },
  } satisfies Stream
}
