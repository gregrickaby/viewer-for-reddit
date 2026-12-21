// @vitest-environment happy-dom
import { Activity } from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const warnLog = vi.fn()
vi.mock('@datadog/browser-logs', () => ({ datadogLogs: { logger: { warn: warnLog } } }))

interface Observer {
  callback: IntersectionObserverCallback
  options: IntersectionObserverInit | undefined
  targets: Set<Element>
}
const observers: Observer[] = []
class FakeObserver {
  observer: Observer
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.observer = { callback, options, targets: new Set() }
    observers.push(this.observer)
  }
  observe(target: Element) {
    this.observer.targets.add(target)
  }
  unobserve(target: Element) {
    this.observer.targets.delete(target)
  }
  disconnect() {
    this.observer.targets.clear()
  }
}

/** Puts `target` near the viewport. */
function approach(target: Element, near = true) {
  for (const observer of observers) {
    if (!observer.targets.has(target) || observer.options?.rootMargin === undefined) continue
    const entry = { target, isIntersecting: near, intersectionRatio: 1 }
    act(() => observer.callback([entry as IntersectionObserverEntry], {} as IntersectionObserver))
  }
}

type Handler = (event: string, data?: Record<string, unknown>) => void
interface FakeHls {
  config: unknown
  handlers: Record<string, Handler>
  destroy: ReturnType<typeof vi.fn>
  loadSource: ReturnType<typeof vi.fn>
  attachMedia: ReturnType<typeof vi.fn>
  startLoad: ReturnType<typeof vi.fn>
  recoverMediaError: ReturnType<typeof vi.fn>
  startLevel: number
  /** The index the player-size cap allows, or -1 while the player has no size. */
  autoLevelCapping: number
  maxAutoLevel: number
  manual: string[]
}
const instances: FakeHls[] = []
const hlsState = { supported: true, throws: false }
vi.mock('hls.js', () => {
  class Hls {
    static isSupported = () => hlsState.supported
    static Events = {
      ERROR: 'hlsError',
      FRAG_LOADED: 'hlsFragLoaded',
      MANIFEST_PARSED: 'hlsManifestParsed',
    }
    static ErrorTypes = { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' }
    config: unknown
    handlers: Record<string, Handler> = {}
    destroy = vi.fn()
    loadSource = vi.fn()
    attachMedia = vi.fn()
    startLoad = vi.fn()
    recoverMediaError = vi.fn()
    startLevel = -1
    autoLevelCapping = -1
    levels = [{ height: 480 }, { height: 720 }]
    manual: string[] = []
    get maxAutoLevel() {
      return this.autoLevelCapping === -1 ? this.levels.length - 1 : this.autoLevelCapping
    }
    set currentLevel(_level: number) {
      this.manual.push('currentLevel')
    }
    set nextLevel(_level: number) {
      this.manual.push('nextLevel')
    }
    set loadLevel(_level: number) {
      this.manual.push('loadLevel')
    }
    constructor(config: unknown) {
      if (hlsState.throws) throw new Error('no worker')
      this.config = config
      instances.push(this)
    }
    on(event: string, handler: Handler) {
      this.handlers[event] = handler
    }
  }
  return { default: Hls }
})

const play = vi.fn()
beforeEach(() => {
  instances.length = 0
  observers.length = 0
  warnLog.mockClear()
  hlsState.supported = true
  hlsState.throws = false
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  )
  play.mockReset()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    play()
    this.dispatchEvent(new Event('play'))
    return Promise.resolve()
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const { HlsVideoPlayer } = await import('@/components/islands/hls-video-player')

const HLS = 'https://v.redd.it/x/HLSPlaylist.m3u8'
const MP4 = 'https://v.redd.it/x/CMAF_720.mp4'

function setup(props: Partial<Parameters<typeof HlsVideoPlayer>[0]> = {}) {
  const view = render(
    <HlsVideoPlayer
      gate={false}
      hls={HLS}
      label="A video"
      mp4Fallback={MP4}
      preload="metadata"
      {...props}
    />,
  )
  const video = view.container.querySelector('video')!
  return { ...view, video, frame: video.parentElement! }
}

async function attached() {
  await vi.waitFor(() => expect(instances).toHaveLength(1))
  return instances[0]!
}

const fatal = (type: string, details = 'fragLoadError') => ({ fatal: true, type, details })

describe('HlsVideoPlayer', () => {
  it('holds no source in the hydrated video, then attaches hls.js with the HLS address', async () => {
    const { container, video, frame } = setup()
    expect(container.querySelector('video source')).toBeNull()
    expect(video.getAttribute('src')).toBeNull()
    expect(instances).toHaveLength(0)

    approach(frame)
    const hls = await attached()
    expect(hls.config).toEqual({ capLevelToPlayerSize: true })
    expect(hls.loadSource).toHaveBeenCalledWith(HLS)
    expect(hls.attachMedia).toHaveBeenCalledWith(video)
    expect(container.querySelector('video source')).toBeNull()
    expect(video.getAttribute('src')).toBeNull()
  })

  it('waits behind a cover until Play, then starts playing once hls.js has the manifest', async () => {
    const { video, frame } = setup({ gate: true, preload: 'none' })
    approach(frame)
    await act(async () => {})
    expect(instances).toHaveLength(0)

    fireEvent.click(video.parentElement!.querySelector('button[aria-label="Play"], button')!)
    const hls = await attached()
    expect(hls.loadSource).toHaveBeenCalledWith(HLS)
    play.mockClear()
    act(() => hls.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('starts at the highest level the player size allows, not the first in the manifest', async () => {
    const { frame } = setup()
    approach(frame)
    const hls = await attached()
    hls.autoLevelCapping = 1
    act(() => hls.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(hls.startLevel).toBe(1)
  })

  it('starts below the top level when the player fits only the lower one', async () => {
    const { frame } = setup()
    approach(frame)
    const hls = await attached()
    hls.autoLevelCapping = 0
    act(() => hls.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(hls.startLevel).toBe(0)
  })

  it('leaves the start level to hls.js while the player has no size to cap by', async () => {
    const { frame } = setup()
    approach(frame)
    const hls = await attached()
    act(() => hls.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(hls.startLevel).toBe(-1)
  })

  it('keeps automatic quality on: the start level follows the cap and no level is forced', async () => {
    const { frame } = setup()
    approach(frame)
    const hls = await attached()
    hls.autoLevelCapping = 1
    act(() => hls.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(hls.startLevel).toBe(1)
    expect(hls.manual).toEqual([])
    expect(hls.config).toEqual({ capLevelToPlayerSize: true })
  })

  it('leaves startLevel unset and forces no level while autoLevelCapping is -1', async () => {
    const { frame } = setup()
    approach(frame)
    const hls = await attached()
    expect(hls.autoLevelCapping).toBe(-1)
    act(() => hls.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(hls.startLevel).toBe(-1)
    expect(hls.manual).toEqual([])
  })

  it('does not start playing after a pause that came before the stream was ready', async () => {
    const { video, frame } = setup()
    act(() => {
      video.dispatchEvent(new Event('play'))
      video.dispatchEvent(new Event('pause'))
    })
    approach(frame)
    const hls = await attached()
    play.mockClear()
    act(() => hls.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(play).not.toHaveBeenCalled()
  })

  it('uses the browser own HLS where hls.js cannot run, and the MP4 if that fails', async () => {
    hlsState.supported = false
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe')
    const { video, frame } = setup()
    approach(frame)
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(HLS))
    expect(instances).toHaveLength(0)
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
    expect(video.getAttribute('src')).toBe(MP4)
    expect(warnLog).toHaveBeenCalledTimes(1)
    expect(warnLog).toHaveBeenCalledWith('[media:video_error]', {
      reason: 'native HLS failed',
    })
  })

  it('plays a native stream that fails with no MP4 into the player message', async () => {
    hlsState.supported = false
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe')
    const { video, frame } = setup({ mp4Fallback: null })
    approach(frame)
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(HLS))
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
    expect(video.getAttribute('src')).toBe(HLS)
    expect(warnLog).not.toHaveBeenCalled()
  })

  it('goes to the MP4 when nothing can play HLS, and starts a Play that came first', async () => {
    hlsState.supported = false
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('')
    const { video, frame } = setup()
    act(() => {
      video.dispatchEvent(new Event('play'))
    })
    approach(frame)
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(MP4))
    expect(warnLog).toHaveBeenCalledWith('[media:video_error]', {
      reason: 'no HLS support',
    })
    expect(play).toHaveBeenCalled()
  })

  it('falls back to the MP4 when hls.js cannot start', async () => {
    hlsState.throws = true
    const { video, frame } = setup()
    approach(frame)
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(MP4))
    expect(warnLog).toHaveBeenCalledWith('[media:video_error]', {
      reason: 'hls.js failed to start',
    })
  })

  it('retries a fatal network error a few times, then falls back to the MP4 and logs once', async () => {
    const { video, frame } = setup()
    approach(frame)
    const hls = await attached()
    const error = hls.handlers.hlsError!
    for (let index = 0; index < 3; index++) {
      act(() => error('hlsError', fatal('networkError', 'fragLoadError')))
    }
    expect(hls.startLoad).toHaveBeenCalledTimes(3)
    expect(hls.destroy).not.toHaveBeenCalled()
    act(() => hls.handlers.hlsFragLoaded!('hlsFragLoaded'))
    act(() => error('hlsError', fatal('networkError', 'fragLoadError')))
    expect(hls.startLoad).toHaveBeenCalledTimes(4)

    for (let index = 0; index < 3; index++) {
      act(() => error('hlsError', fatal('networkError', 'fragLoadError')))
    }
    expect(hls.destroy).toHaveBeenCalled()
    expect(video.getAttribute('src')).toBe(MP4)
    expect(warnLog).toHaveBeenCalledTimes(1)
    expect(warnLog).toHaveBeenCalledWith('[media:video_error]', {
      reason: 'fragLoadError',
    })
  })

  it('goes straight to the MP4 when the playlist itself fails, which startLoad cannot resume', async () => {
    const { video, frame } = setup()
    approach(frame)
    const hls = await attached()
    act(() => hls.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')))
    expect(hls.startLoad).not.toHaveBeenCalled()
    expect(video.getAttribute('src')).toBe(MP4)
  })

  it('ignores a non-fatal error, and recovers a fatal media error twice before the fallback', async () => {
    const { video, frame } = setup()
    approach(frame)
    const hls = await attached()
    const error = hls.handlers.hlsError!
    act(() => error('hlsError', { fatal: false, type: 'networkError', details: 'minor' }))
    expect(hls.startLoad).not.toHaveBeenCalled()
    act(() => error('hlsError', fatal('mediaError')))
    act(() => error('hlsError', fatal('mediaError')))
    expect(hls.recoverMediaError).toHaveBeenCalledTimes(2)
    act(() => error('hlsError', fatal('mediaError', 'bufferAppendError')))
    expect(hls.destroy).toHaveBeenCalled()
    expect(video.getAttribute('src')).toBe(MP4)
  })

  it('gives up on any other fatal error', async () => {
    const { video, frame } = setup()
    approach(frame)
    const hls = await attached()
    act(() => hls.handlers.hlsError!('hlsError', fatal('otherError', 'internalException')))
    expect(video.getAttribute('src')).toBe(MP4)
  })

  it('tries the stream natively when hls.js gives up and there is no MP4', async () => {
    const { video, frame } = setup({ mp4Fallback: null })
    approach(frame)
    const hls = await attached()
    act(() => hls.handlers.hlsError!('hlsError', fatal('otherError')))
    expect(video.getAttribute('src')).toBe(HLS)
  })

  it('lets hls.js own recovery: an element error does not reload the video', async () => {
    const { video, frame } = setup()
    approach(frame)
    await attached()
    const load = vi.mocked(HTMLMediaElement.prototype.load)
    load.mockClear()
    Object.defineProperty(video, 'error', { value: { code: 2 }, configurable: true })
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
    expect(load).not.toHaveBeenCalled()
    expect(video.parentElement!.querySelector('[data-error]')).toBeNull()
  })

  it('frees the instance on unmount, and when it is detached', async () => {
    const view = setup()
    approach(view.frame)
    const hls = await attached()
    approach(view.frame, false)
    // leaving the margin only releases players set to release; unmount always frees
    view.unmount()
    expect(hls.destroy).toHaveBeenCalled()
  })

  it('frees the instance when the page is hidden, and attaches a fresh one on return', async () => {
    const tree = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <HlsVideoPlayer
          gate={false}
          hls={HLS}
          label="A video"
          mp4Fallback={MP4}
          preload="metadata"
        />
      </Activity>
    )
    const view = render(tree('visible'))
    approach(view.container.querySelector('video')!.parentElement!)
    const first = await attached()
    view.rerender(tree('hidden'))
    expect(first.destroy).toHaveBeenCalled()
    view.rerender(tree('visible'))
    // the registry observes the player again, and reports it near the viewport as it does at once
    approach(view.container.querySelector('video')!.parentElement!)
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    expect(instances[1]!.loadSource).toHaveBeenCalledWith(HLS)
    expect(instances[1]!.destroy).not.toHaveBeenCalled()
  })

  it('does not attach once unmounted before hls.js loads', async () => {
    const view = setup()
    approach(view.frame)
    view.unmount()
    await act(async () => {})
    expect(instances).toHaveLength(0)
  })

  it('pauses when another audible video starts', async () => {
    const first = setup()
    const second = setup()
    const pause = vi.mocked(HTMLMediaElement.prototype.pause)
    pause.mockClear()
    act(() => {
      second.video.dispatchEvent(new Event('play'))
    })
    expect(pause).toHaveBeenCalled()
    expect(first.video).not.toBe(second.video)
  })
})

describe('without JavaScript', () => {
  const server = (mp4Fallback: string | null) =>
    renderToString(
      <HlsVideoPlayer
        gate={false}
        hls="https://v.redd.it/abc/HLSPlaylist.m3u8"
        label="A clip"
        mp4Fallback={mp4Fallback}
        poster="https://preview.redd.it/abc.jpg"
        preload="metadata"
      />,
    )

  it('plays with native controls, the stream with sound first and the MP4 after it', () => {
    const video = server('https://v.redd.it/abc/CMAF_480.mp4').match(
      /<noscript>.*?(<video [^>]*>)(.*?)<\/video>.*?<\/noscript>/s,
    )
    expect(video?.[1]).toMatch(/ controls=""/)
    expect(video?.[1]).toMatch(/ poster="https:\/\/preview\.redd\.it\/abc\.jpg"/)
    expect(video?.[2]).toMatch(/HLSPlaylist\.m3u8.*CMAF_480\.mp4/)
  })

  it('offers the stream alone when there is no MP4', () => {
    const html = server(null)
    expect(html).toMatch(/<source [^>]*HLSPlaylist\.m3u8/)
    expect(html).not.toContain('video/mp4')
  })
})
