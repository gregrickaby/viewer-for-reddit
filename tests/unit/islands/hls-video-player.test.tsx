// @vitest-environment happy-dom
import { Activity, useState } from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

beforeAll(async () => {
  await (await import('@/components/design/media/video-player')).loadVideoControls()
  await (await import('@/components/islands/hls-video-player')).loadHlsEngine()
})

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
  levels: { height: number }[]
  /** The index the player-size cap allows, or -1 while the player has no size. */
  autoLevelCapping: number
  maxAutoLevel: number
  manual: string[]
  picked: number[]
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
    // A new load starts the element from the beginning.
    attachMedia = vi.fn((video: HTMLVideoElement) => {
      video.currentTime = 0
    })
    startLoad = vi.fn()
    recoverMediaError = vi.fn()
    startLevel = -1
    autoLevelCapping = -1
    levels = [{ height: 480 }, { height: 720 }]
    manual: string[] = []
    picked: number[] = []
    get maxAutoLevel() {
      return this.autoLevelCapping === -1 ? this.levels.length - 1 : this.autoLevelCapping
    }
    set currentLevel(_level: number) {
      this.manual.push('currentLevel')
    }
    set nextLevel(level: number) {
      this.picked.push(level)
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
  // A new source starts the element from the beginning, as a browser does.
  for (const name of ['setAttribute', 'removeAttribute'] as const) {
    const real = Element.prototype[name] as (this: Element, ...args: string[]) => void
    vi.spyOn(HTMLVideoElement.prototype, name).mockImplementation(function (
      this: HTMLVideoElement,
      ...args: string[]
    ) {
      real.apply(this, args)
      if (args[0] === 'src') this.currentTime = 0
    })
  }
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
const { MAX_ATTACHED, registerPlayer } = await import('@/components/islands/player-registry')
const { InPost, useMarkPostOpen } = await import('@/components/islands/post-open')
const { takePlace } = await import('@/components/islands/video-place')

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
    expect(hls.config).toEqual({ autoStartLoad: false, capLevelToPlayerSize: true })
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
    expect(hls.config).toEqual({ autoStartLoad: false, capLevelToPlayerSize: true })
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
    vi.useFakeTimers()
    const error = (event: string, data: Record<string, unknown>) => {
      hls.handlers.hlsError!(event, data)
      vi.advanceTimersByTime(10_000)
    }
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
    vi.useRealTimers()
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

  it('frees the instance when it is unloaded to make room, and on unmount', async () => {
    const view = setup()
    approach(view.frame)
    const hls = await attached()
    const others = Array.from({ length: MAX_ATTACHED }, () => document.createElement('div'))
    const cleanups = others.map((element) => registerPlayer(element, { attach: () => {} }))
    await act(async () => others.forEach((element) => approach(element)))
    expect(hls.destroy).toHaveBeenCalledTimes(1)
    cleanups.forEach((done) => done())
  })

  it('frees the instance on unmount', async () => {
    const view = setup()
    approach(view.frame)
    const hls = await attached()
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
    expect(pause.mock.contexts).toEqual([first.video])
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
    expect(video?.[2]).toMatch(
      /<source [^>]*HLSPlaylist\.m3u8" type="application\/vnd\.apple\.mpegurl"/,
    )
  })

  it('offers the stream alone when there is no MP4', () => {
    const html = server(null)
    expect(html).toMatch(/<source [^>]*HLSPlaylist\.m3u8/)
    expect(html).not.toContain('video/mp4')
  })
})

/** Reports how much of `target` shows. */
function visible(target: Element, ratio: number) {
  for (const observer of observers) {
    if (!observer.targets.has(target) || observer.options?.threshold === undefined) continue
    const entry = { target, isIntersecting: ratio > 0, intersectionRatio: ratio }
    act(() => observer.callback([entry as IntersectionObserverEntry], {} as IntersectionObserver))
  }
}

function OpenPost() {
  useMarkPostOpen()
  return null
}

describe('a player out of reach', () => {
  const pause = () => vi.mocked(HTMLMediaElement.prototype.pause)

  it('keeps playing while part of it shows, and pauses once nothing does', () => {
    const { video, frame } = setup()
    pause().mockClear()
    visible(frame, 0.2)
    expect(pause()).not.toHaveBeenCalled()
    visible(frame, 0)
    expect(pause().mock.contexts).toEqual([video])
  })

  it('pauses when a post opens over its page, but not inside that post', () => {
    const tree = (open: boolean) => (
      <>
        <HlsVideoPlayer gate={false} hls={HLS} label="Under" mp4Fallback={MP4} preload="none" />
        <InPost value>
          <HlsVideoPlayer gate={false} hls={HLS} label="Inside" mp4Fallback={MP4} preload="none" />
          {open ? <OpenPost /> : null}
        </InPost>
      </>
    )
    const view = render(tree(false))
    pause().mockClear()
    view.rerender(tree(true))
    expect(pause().mock.contexts).toEqual([view.container.querySelector('video')])
  })
})

describe('the download before Play', () => {
  it('starts only once Play is pressed', async () => {
    const { video, frame } = setup()
    approach(frame)
    const hls = await attached()
    act(() => hls.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(hls.startLoad).not.toHaveBeenCalled()
    act(() => {
      video.dispatchEvent(new Event('play'))
    })
    expect(hls.startLoad).toHaveBeenCalledTimes(1)
  })
})

describe('the quality menu', () => {
  async function parsed(levels: { height: number }[]) {
    const view = setup()
    approach(view.frame)
    const hls = await attached()
    hls.levels = levels
    act(() => hls.handlers.hlsManifestParsed!('hlsManifestParsed'))
    act(() => {
      view.video.dispatchEvent(new Event('play'))
    })
    fireEvent.click(view.getByRole('button', { name: 'Settings' }))
    return { ...view, hls }
  }

  it('offers Auto and the stream heights, and switches to the one chosen', async () => {
    const view = await parsed([{ height: 480 }, { height: 720 }])
    fireEvent.click(view.getByRole('menuitem', { name: /Video quality.*Auto/ }))
    const options = view.getAllByRole('menuitemradio').map((item) => item.textContent)
    expect(options).toEqual(['Auto', '720p', '480p'])
    fireEvent.click(view.getByRole('menuitemradio', { name: '480p' }))
    expect(view.hls.manual).toEqual(['nextLevel'])
    expect(view.hls.picked).toEqual([0])
  })

  it('has no quality row when there is one height', async () => {
    const view = await parsed([{ height: 720 }])
    expect(view.queryByRole('menuitem', { name: /Video quality/ })).toBeNull()
  })
})

describe('a lost connection', () => {
  const online = (value: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value)
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('waits for the connection while offline, without giving up', async () => {
    const { video, frame } = setup()
    approach(frame)
    const hls = await attached()
    online(false)
    act(() => hls.handlers.hlsError!('hlsError', fatal('networkError')))
    expect(hls.startLoad).not.toHaveBeenCalled()
    expect(video.getAttribute('src')).toBeNull()
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(hls.startLoad).toHaveBeenCalledTimes(1)
  })

  it('keeps the place in the MP4, and rebuilds the stream when the connection returns', async () => {
    const { video, frame } = setup()
    approach(frame)
    const hls = await attached()
    act(() => {
      video.dispatchEvent(new Event('play'))
    })
    video.currentTime = 42
    Object.defineProperty(video, 'paused', { value: false, configurable: true })
    play.mockClear()
    act(() => hls.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')))
    expect(video.getAttribute('src')).toBe(MP4)
    expect(video.currentTime).toBe(42)
    expect(play).toHaveBeenCalled()

    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    expect(instances[1]!.loadSource).toHaveBeenCalledWith(HLS)
    act(() => instances[1]!.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(instances[1]!.startLoad).toHaveBeenCalledWith(42)
  })
})

describe('after a rebuild or while offline', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('loads the playlist again once back online, when it was never read', async () => {
    const { frame } = setup()
    approach(frame)
    const hls = await attached()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    act(() => hls.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')))
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(hls.loadSource).toHaveBeenCalledTimes(2)
  })

  it('keeps the chosen quality, can go back to Auto, and tries again on a later press', async () => {
    const view = setup()
    approach(view.frame)
    const first = await attached()
    act(() => first.handlers.hlsManifestParsed!('hlsManifestParsed'))
    act(() => {
      view.video.dispatchEvent(new Event('play'))
    })
    const choose = (name: string) => {
      fireEvent.click(view.getByRole('button', { name: 'Settings' }))
      fireEvent.click(view.getByRole('menuitem', { name: /Video quality/ }))
      fireEvent.click(view.getByRole('menuitemradio', { name }))
    }
    choose('480p')
    const now = Date.now()
    act(() => first.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')))
    vi.spyOn(Date, 'now').mockReturnValue(now + 60_000)
    await act(async () => {
      view.video.dispatchEvent(new Event('play'))
    })
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    act(() => instances[1]!.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(instances[1]!.startLevel).toBe(0)
    choose('Auto')
    // The rebuilt stream gets the choice again, then Auto.
    expect(instances[1]!.picked).toEqual([0, -1])
  })
})

describe('a burst of errors', () => {
  it('counts as one try while a retry is waiting', async () => {
    const { video, frame } = setup()
    approach(frame)
    const hls = await attached()
    vi.useFakeTimers()
    for (let index = 0; index < 5; index++) {
      act(() => hls.handlers.hlsError!('hlsError', fatal('networkError')))
    }
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(hls.startLoad).toHaveBeenCalledTimes(1)
    expect(video.getAttribute('src')).toBeNull()
    vi.useRealTimers()
  })
})

describe('a press soon after the stream was lost', () => {
  it('plays the MP4 and does not try the stream again yet', async () => {
    const { video, frame } = setup()
    approach(frame)
    const hls = await attached()
    act(() => hls.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')))
    await act(async () => {
      video.dispatchEvent(new Event('play'))
    })
    expect(video.getAttribute('src')).toBe(MP4)
    expect(instances).toHaveLength(1)
  })
})

describe('a player unloaded to make room', () => {
  it('comes back at the same time, paused', async () => {
    const { video, frame } = setup()
    approach(frame)
    const first = await attached()
    video.currentTime = 80
    const others = Array.from({ length: MAX_ATTACHED }, () => document.createElement('div'))
    const cleanups = others.map((element) => registerPlayer(element, { attach: () => {} }))
    await act(async () => others.forEach((element) => approach(element)))
    expect(first.destroy).toHaveBeenCalled()
    // The real element forgets its position with its source.
    video.currentTime = 0
    cleanups.forEach((done) => done())
    await act(async () => visible(frame, 1))
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    play.mockClear()
    act(() => instances[1]!.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(video.currentTime).toBe(80)
    expect(play).not.toHaveBeenCalled()
    act(() => {
      video.dispatchEvent(new Event('play'))
    })
    expect(instances[1]!.startLoad).toHaveBeenCalledWith(80)
  })
})

describe('a dead zone the browser does not report', () => {
  /** The MP4 fails too, for good. */
  function mp4Fails(video: HTMLVideoElement) {
    Object.defineProperty(video, 'error', { value: { code: 4 }, configurable: true })
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
  }

  it('offers Try again on the message, which brings the stream back where it was', async () => {
    const view = setup()
    approach(view.frame)
    const first = await attached()
    view.video.currentTime = 42
    act(() => first.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')))
    mp4Fails(view.video)
    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: 'Try again' }))
    })
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    play.mockClear()
    act(() => instances[1]!.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(view.video.currentTime).toBe(42)
    expect(play).toHaveBeenCalled()
    expect(view.queryByRole('alert')).toBeNull()
  })

  it('keeps the place when the browser own HLS gives way to the MP4', async () => {
    hlsState.supported = false
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe')
    const { video, frame } = setup()
    approach(frame)
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(HLS))
    video.currentTime = 17
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
    expect(video.getAttribute('src')).toBe(MP4)
    expect(video.currentTime).toBe(17)
  })
})

describe('a stream that fails while still coming back to its place', () => {
  it('resumes there, not at the start', async () => {
    const { video, frame } = setup()
    approach(frame)
    const first = await attached()
    video.currentTime = 80
    const others = Array.from({ length: MAX_ATTACHED }, () => document.createElement('div'))
    const cleanups = others.map((element) => registerPlayer(element, { attach: () => {} }))
    await act(async () => others.forEach((element) => approach(element)))
    expect(first.destroy).toHaveBeenCalled()
    cleanups.forEach((done) => done())
    await act(async () => visible(frame, 1))
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    // It fails before the playlist is read, so the place was never put back.
    act(() =>
      instances[1]!.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')),
    )
    expect(video.getAttribute('src')).toBe(MP4)
    expect(video.currentTime).toBe(80)
  })
})

describe('a rebuilt stream that fails before it is ready', () => {
  async function rebuilding() {
    const view = setup()
    approach(view.frame)
    const first = await attached()
    act(() => {
      view.video.dispatchEvent(new Event('play'))
    })
    let paused = false
    Object.defineProperty(view.video, 'paused', { get: () => paused, configurable: true })
    act(() => first.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')))
    // The stream comes back, and its new element has not started to play.
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    paused = true
    return view
  }
  const failAgain = () =>
    act(() =>
      instances[1]!.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')),
    )

  it('still plays the MP4', async () => {
    await rebuilding()
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    play.mockClear()
    failAgain()
    expect(play).toHaveBeenCalled()
  })

  it('stays paused when the reader paused while it was coming back', async () => {
    const { video } = await rebuilding()
    act(() => {
      video.dispatchEvent(new Event('play'))
      video.dispatchEvent(new Event('pause'))
    })
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    play.mockClear()
    failAgain()
    expect(play).not.toHaveBeenCalled()
  })
})

describe('the "No audio" note', () => {
  it('shows once the silent MP4 takes over from a failed stream', async () => {
    const { queryByText, frame } = setup()
    approach(frame)
    const hls = await attached()
    expect(queryByText('No audio')).toBeNull()
    act(() => hls.handlers.hlsError!('hlsError', fatal('otherError')))
    expect(queryByText('No audio')).not.toBeNull()
  })

  it('stays away from a stream the browser plays itself', async () => {
    hlsState.supported = false
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe')
    const { video, frame, queryByText } = setup()
    approach(frame)
    await vi.waitFor(() => expect(video.getAttribute('src')).toBe(HLS))
    expect(queryByText('No audio')).toBeNull()
  })

  it('shows from the start for a video Reddit says has no sound', () => {
    expect(setup({ hasAudio: false }).queryByText('No audio')).not.toBeNull()
  })
})

/** A feed player for each of `feed`, and, once open, a post with a player for each of `post`. */
function FeedAndPost({
  feed = [HLS],
  post = [HLS],
  open = false,
  gate = false,
  version = 0,
}: {
  feed?: string[]
  post?: string[]
  open?: boolean
  gate?: boolean
  version?: number
}) {
  const player = (hls: string, label: string, covered: boolean) => (
    <HlsVideoPlayer gate={covered} hls={hls} label={label} mp4Fallback={MP4} preload="metadata" />
  )
  return (
    <>
      {feed.map((hls, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- the list never changes
        <div data-feed key={index}>
          {player(hls, 'In the feed', false)}
        </div>
      ))}
      {open ? (
        <InPost value>
          <OpenPost />
          {post.map((hls, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- the list never changes
            <div data-post key={`${version}-${index}`}>
              {player(hls, 'In the post', gate)}
            </div>
          ))}
        </InPost>
      ) : null}
    </>
  )
}

const videosIn = (container: HTMLElement, part: 'feed' | 'post') => [
  ...container.querySelectorAll<HTMLVideoElement>(`[data-${part}] video`),
]

/** Brings `videos` near the viewport, one at a time, and reads each one's playlist. */
async function ready(videos: HTMLVideoElement[]) {
  const streams: FakeHls[] = []
  for (const video of videos) {
    const before = instances.length
    approach(video.parentElement!)
    await vi.waitFor(() => expect(instances).toHaveLength(before + 1))
    const stream = instances[before]!
    act(() => stream.handlers.hlsManifestParsed!('hlsManifestParsed'))
    streams.push(stream)
  }
  return streams
}

const set = (
  video: HTMLVideoElement,
  name: 'duration' | 'ended' | 'paused' | 'readyState',
  value: unknown,
) => Object.defineProperty(video, name, { configurable: true, value })

describe('a video that moves between a feed and its post', () => {
  async function feedPage(props: Parameters<typeof FeedAndPost>[0] = {}) {
    const view = render(<FeedAndPost {...props} />)
    const feed = videosIn(view.container, 'feed')
    const streams = await ready(feed)
    const show = (more: Parameters<typeof FeedAndPost>[0]) =>
      view.rerender(<FeedAndPost {...props} {...more} />)
    return { ...view, feed, streams, show, post: () => videosIn(view.container, 'post') }
  }

  it('hands an ended video over at 0:00, stopped, with its sound', async () => {
    const page = await feedPage()
    const [feed] = page.feed
    feed!.currentTime = 120
    feed!.volume = 0.6
    set(feed!, 'ended', true)
    play.mockClear()
    page.show({ open: true })
    await ready(page.post())
    expect(page.post()[0]!.currentTime).toBe(0)
    expect(page.post()[0]!.volume).toBe(0.6)
    expect(play).not.toHaveBeenCalled()
  })

  it('hands nothing over from a video never played', async () => {
    const page = await feedPage()
    page.show({ open: true })
    expect(takePlace(HLS)).toBeUndefined()
  })

  it('loads nothing behind a cover in the post, and resumes at the spot on Play', async () => {
    const page = await feedPage()
    page.feed[0]!.currentTime = 10
    set(page.feed[0]!, 'paused', false)
    play.mockClear()
    page.show({ open: true, gate: true })
    const [video] = page.post()
    approach(video!.parentElement!)
    await act(async () => {})
    expect(instances).toHaveLength(1)
    expect(play).not.toHaveBeenCalled()

    act(() => {
      video!.dispatchEvent(new Event('play'))
    })
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    act(() => instances[1]!.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(video!.currentTime).toBe(10)
  })

  it('moves a feed video unloaded while the post was open', async () => {
    const page = await feedPage()
    const [feed] = page.feed
    feed!.currentTime = 10
    page.show({ open: true })
    const others = Array.from({ length: MAX_ATTACHED }, () => document.createElement('div'))
    const cleanups = others.map((element) => registerPlayer(element, { attach: () => {} }))
    await act(async () => others.forEach((element) => approach(element)))
    expect(page.streams[0]!.destroy).toHaveBeenCalled()
    // The real element forgets its position with its source.
    feed!.currentTime = 0
    const [stream] = await ready(page.post())
    page.post()[0]!.currentTime = 25
    set(page.post()[0]!, 'readyState', 4)
    page.show({ open: false })
    expect(stream!.destroy).toHaveBeenCalled()

    play.mockClear()
    await act(async () => visible(feed!.parentElement!, 1))
    await vi.waitFor(() => expect(instances).toHaveLength(3))
    act(() => instances[2]!.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(feed!.currentTime).toBe(25)
    expect(play).not.toHaveBeenCalled()
    cleanups.forEach((done) => done())
  })

  it('gives each video of a gallery its own spot', async () => {
    const other = 'https://v.redd.it/y/HLSPlaylist.m3u8'
    const page = await feedPage({ feed: [HLS, other], post: [HLS, other] })
    page.feed[0]!.currentTime = 10
    page.feed[1]!.currentTime = 20
    page.show({ open: true })
    await ready(page.post())
    expect(page.post().map((video) => video.currentTime)).toEqual([10, 20])
  })

  it('takes the copy that is playing when a feed shows one video twice', async () => {
    const page = await feedPage({ feed: [HLS, HLS] })
    page.feed[0]!.currentTime = 40
    page.feed[1]!.currentTime = 5
    set(page.feed[1]!, 'paused', false)
    page.show({ open: true })
    await ready(page.post())
    expect(page.post()[0]!.currentTime).toBe(5)
  })

  it('keeps the spot when the post falls back to the MP4', async () => {
    const page = await feedPage()
    page.feed[0]!.currentTime = 10
    page.show({ open: true })
    const [video] = page.post()
    approach(video!.parentElement!)
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    act(() =>
      instances[1]!.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')),
    )
    expect(video!.getAttribute('src')).toBe(MP4)
    expect(video!.currentTime).toBe(10)
  })

  it('counts a Play that was still waiting for the feed stream as playing', async () => {
    const view = render(<FeedAndPost />)
    const [feed] = videosIn(view.container, 'feed')
    act(() => {
      feed!.dispatchEvent(new Event('play'))
    })
    view.rerender(<FeedAndPost open />)
    play.mockClear()
    const [video] = videosIn(view.container, 'post')
    approach(video!.parentElement!)
    await vi.waitFor(() =>
      expect(instances.some((each) => each.attachMedia.mock.calls[0]?.[0] === video)).toBe(true),
    )
    const stream = instances.find((each) => each.attachMedia.mock.calls[0]?.[0] === video)!
    act(() => stream.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('resumes in the post after the player there is remounted, and hands that spot back', async () => {
    const page = await feedPage()
    page.feed[0]!.currentTime = 10
    set(page.feed[0]!, 'readyState', 4)
    page.show({ open: true })
    await ready(page.post())
    page.post()[0]!.currentTime = 25

    page.show({ open: true, version: 1 })
    await ready(page.post())
    expect(page.post()[0]!.currentTime).toBe(25)

    // Sent back to the start: that is the spot now, not the one it resumed from.
    set(page.post()[0]!, 'readyState', 4)
    page.post()[0]!.currentTime = 0
    page.show({ open: false })
    expect(page.feed[0]!.currentTime).toBe(0)
  })

  it.each([
    [25, 25],
    // Back at the start: hls.js is told no position, not the one the post was handed.
    [0, -1],
  ])('comes back to %is after the page holding the post is hidden', async (seconds, from) => {
    const tree = (open: boolean, mode: 'visible' | 'hidden' = 'visible') => (
      <>
        <FeedAndPost />
        {open ? (
          <Activity mode={mode}>
            <InPost value>
              <OpenPost />
              <div data-post>
                <HlsVideoPlayer
                  gate={false}
                  hls={HLS}
                  label="Post"
                  mp4Fallback={MP4}
                  preload="metadata"
                />
              </div>
            </InPost>
          </Activity>
        ) : null}
      </>
    )
    const view = render(tree(false))
    const [feed] = videosIn(view.container, 'feed')
    await ready([feed!])
    feed!.currentTime = 10
    view.rerender(tree(true))
    const [video] = videosIn(view.container, 'post')
    await ready([video!])
    expect(video!.currentTime).toBe(10)
    set(video!, 'readyState', 4)
    video!.currentTime = seconds

    view.rerender(tree(true, 'hidden'))
    view.rerender(tree(true))
    await ready([video!])
    act(() => {
      video!.dispatchEvent(new Event('play'))
    })
    expect(instances.at(-1)!.startLoad).toHaveBeenLastCalledWith(from)

    view.rerender(tree(false))
    expect(feed!.currentTime).toBe(seconds)
  })
})

/** A player on a screen, marked so a test can find it. */
function Card({ at, hls = HLS }: { at: string; hls?: string }) {
  return (
    <div data-at={at}>
      <HlsVideoPlayer gate={false} hls={hls} label={at} mp4Fallback={MP4} preload="metadata" />
    </div>
  )
}

/** As `PostStack` is: the component that counts the post holds `InPost`, and comes before the page. */
function Stack({ hls = HLS, refresh = '' }: { hls?: string; refresh?: string }) {
  useMarkPostOpen()
  return (
    <InPost value>
      <Card at="post" hls={`${hls}${refresh}`} key={refresh} />
    </InPost>
  )
}

/** A feed with a post over it, and another page the reader can go to and come Back from. */
function App({
  away = false,
  other,
  path = 'a',
  post,
}: {
  away?: boolean
  other?: string
  path?: string
  post?: string | null
}) {
  return (
    <>
      <Activity mode={away ? 'hidden' : 'visible'}>
        {/* The stack leaves as the path changes, hidden page or not. */}
        {post !== null && !away ? <Stack hls={post} key={path} /> : null}
        <Card at="feed" />
      </Activity>
      {other ? (
        <Activity mode={away ? 'visible' : 'hidden'}>
          <Card at="other" hls={other} />
        </Activity>
      ) : null}
    </>
  )
}

const videoAt = (container: HTMLElement, at: string) =>
  container.querySelector<HTMLVideoElement>(`[data-at="${at}"] video`)!

describe('a place that outlasts its post', () => {
  /** The feed at 10s, and the post open over it at 25s with its own sound and speed. */
  async function watched() {
    const view = render(<App post={null} />)
    const feed = videoAt(view.container, 'feed')
    await ready([feed])
    feed.currentTime = 10
    view.rerender(<App />)
    const post = videoAt(view.container, 'post')
    await ready([post])
    post.currentTime = 25
    Object.assign(post, { volume: 0.6, muted: true, defaultPlaybackRate: 1.5, playbackRate: 1.5 })
    return { ...view, feed }
  }

  it('carries on when one post replaces another at once', async () => {
    const view = await watched()
    view.rerender(<App path="b" />)
    const post = videoAt(view.container, 'post')
    await ready([post])
    expect(post.currentTime).toBe(25)

    view.rerender(<App path="b" post={null} />)
    expect(view.feed.currentTime).toBe(25)
  })

  it.each([
    ['another video', 'https://v.redd.it/y/HLSPlaylist.m3u8'],
    ['the same video, untouched', HLS],
  ])('carries on after Back from a page showing %s', async (_, other) => {
    const view = await watched()
    view.rerender(<App away other={other} />)
    view.rerender(<App other={other} />)
    const post = videoAt(view.container, 'post')
    await ready([post])
    expect(post.currentTime).toBe(25)
    expect([post.volume, post.muted, post.playbackRate]).toEqual([0.6, true, 1.5])

    view.rerender(<App other={other} post={null} />)
    // Hidden, the feed's video lost its source: it takes the spot as the stream comes back.
    await ready([view.feed])
    expect(view.feed.currentTime).toBe(25)
  })

  it('leaves an ended video at its end as a post without it opens and closes', async () => {
    const view = render(<App post={null} />)
    const feed = videoAt(view.container, 'feed')
    await ready([feed])
    feed.currentTime = 120
    set(feed, 'ended', true)
    view.rerender(<App post="https://v.redd.it/y/HLSPlaylist.m3u8" />)
    view.rerender(<App post={null} />)
    expect(feed.currentTime).toBe(120)
  })
})

const T = 'https://v.redd.it/t/HLSPlaylist.m3u8'

/** Home and a community page listing the same video, each kept while hidden, under the posts. */
function Site({
  page = 'home',
  posts = [],
  refresh = '',
  drawn = '',
}: {
  /** `loading` is a page on its way: it arrives after the post before it has left. */
  page?: 'home' | 'loading' | 'community'
  posts?: string[]
  /** As `refresh()` after a comment: the community page and the post draw their players anew. */
  refresh?: string
  /** Home draws its player anew. */
  drawn?: string
}) {
  const [visited, setVisited] = useState(page === 'community')
  if (page === 'community' && !visited) setVisited(true)
  return (
    <>
      {posts.map((hls) => (
        <Stack hls={hls} key={hls} refresh={refresh} />
      ))}
      <Activity mode={page === 'home' ? 'visible' : 'hidden'}>
        <Card at="feed" key={drawn} />
      </Activity>
      {visited ? (
        <Activity mode={page === 'community' ? 'visible' : 'hidden'}>
          <Card at="community" hls={`${HLS}${refresh}`} key={refresh} />
        </Activity>
      ) : null}
    </>
  )
}

describe('a place across pages and posts', () => {
  /** Home's video at 10s, and its post open over it, watched to 25s. */
  async function watched(strict = false) {
    const view = render(<Site />, { reactStrictMode: strict })
    const feed = videoAt(view.container, 'feed')
    await stream(feed)
    feed.currentTime = 10
    view.rerender(<Site posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    post.currentTime = 25
    return { ...view, feed }
  }

  /** As `ready`, for a render where Strict Mode may make more than one instance. */
  async function stream(video: HTMLVideoElement) {
    const before = instances.length
    approach(video.parentElement!)
    await vi.waitFor(() => expect(instances.length).toBeGreaterThan(before))
    act(() => instances.at(-1)!.handlers.hlsManifestParsed!('hlsManifestParsed'))
  }

  it('keeps a post spot past a community page where another post opens', async () => {
    const view = await watched()
    view.rerender(<Site page="loading" />)
    view.rerender(<Site page="community" />)
    const untouched = videoAt(view.container, 'community')
    await stream(untouched)
    view.rerender(<Site page="community" posts={[T]} />)
    view.rerender(<Site page="community" />)
    expect(untouched.currentTime).toBe(0)

    view.rerender(<Site posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(25)

    view.rerender(<Site />)
    await stream(view.feed)
    expect(view.feed.currentTime).toBe(25)
  })

  it('starts at 0:00 in a post opened from an untouched copy', async () => {
    const view = await watched()
    view.rerender(<Site page="loading" />)
    view.rerender(<Site page="community" />)
    await stream(videoAt(view.container, 'community'))
    view.rerender(<Site page="community" posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(0)
  })

  it.each([
    ['replaces it', [[HLS]]],
    ['opens before it leaves', [[T, HLS], [HLS]]],
  ])('does not start by itself in a post that %s', async (_, steps) => {
    const view = render(<Site />)
    const feed = videoAt(view.container, 'feed')
    await stream(feed)
    feed.currentTime = 10
    set(feed, 'paused', false)
    view.rerender(<Site posts={[T]} />)
    set(feed, 'paused', true)
    play.mockClear()
    for (const posts of steps) view.rerender(<Site posts={posts} />)
    const post = [...view.container.querySelectorAll<HTMLVideoElement>('[data-at="post"] video')]
    await stream(post.at(-1)!)
    expect(post.at(-1)!.currentTime).toBe(10)
    expect(play).not.toHaveBeenCalled()
  })

  it('gives Home the post spot after another post opens over the untouched copy', async () => {
    const view = await watched()
    view.rerender(<Site page="loading" />)
    view.rerender(<Site page="community" />)
    await stream(videoAt(view.container, 'community'))
    view.rerender(<Site page="community" posts={[T]} />)

    play.mockClear()
    view.rerender(<Site />)
    await stream(view.feed)
    expect(view.feed.currentTime).toBe(25)
    expect(play).not.toHaveBeenCalled()
  })

  it('tells an untouched video from a touched one where the volume cannot be written', async () => {
    // As iOS Safari: a write to `volume` is dropped, and it always reads 1.
    const spies = [
      vi.spyOn(HTMLMediaElement.prototype, 'volume', 'get').mockReturnValue(1),
      vi.spyOn(HTMLMediaElement.prototype, 'volume', 'set').mockImplementation(() => {}),
    ]
    try {
      const view = await watched()
      view.rerender(<Site page="loading" />)
      view.rerender(<Site page="community" />)
      await stream(videoAt(view.container, 'community'))

      view.rerender(<Site posts={[HLS]} />)
      const post = videoAt(view.container, 'post')
      await stream(post)
      expect(post.currentTime).toBe(25)

      play.mockClear()
      view.rerender(<Site />)
      await stream(view.feed)
      expect(view.feed.currentTime).toBe(25)
      expect(play).not.toHaveBeenCalled()
    } finally {
      spies.forEach((spy) => spy.mockRestore())
    }
  })

  it('counts a volume the reader changed as touched', async () => {
    const view = render(<Site />)
    const feed = videoAt(view.container, 'feed')
    await stream(feed)
    feed.volume = 0.6
    view.rerender(<Site posts={[HLS]} />)
    expect(videoAt(view.container, 'post').volume).toBe(0.6)
  })

  /** A post of the same video opened from the community page, where nobody has touched it. */
  async function untouchedPost() {
    const view = await watched()
    view.rerender(<Site page="loading" />)
    view.rerender(<Site page="community" />)
    await stream(videoAt(view.container, 'community'))
    view.rerender(<Site page="community" posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(0)
    view.rerender(<Site page="community" />)
    return view
  }

  it('keeps the spot after an untouched post closes, for Back to the post over Home', async () => {
    const view = await untouchedPost()
    view.rerender(<Site posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(25)
  })

  it('keeps the spot after an untouched post closes, for Back to Home', async () => {
    const view = await untouchedPost()
    play.mockClear()
    view.rerender(<Site />)
    await stream(view.feed)
    expect(view.feed.currentTime).toBe(25)
    expect(play).not.toHaveBeenCalled()
  })

  it('takes a post sent back to 0:00 as its new spot', async () => {
    const view = await watched()
    const post = videoAt(view.container, 'post')
    view.rerender(<Site />)
    view.rerender(<Site posts={[HLS]} />)
    const again = videoAt(view.container, 'post')
    expect(again).not.toBe(post)
    await stream(again)
    set(again, 'readyState', 4)
    again.currentTime = 0
    view.rerender(<Site />)
    expect(view.feed.currentTime).toBe(0)
  })

  it.each([
    ['muted it', { muted: true }],
    ['changed its volume', { volume: 0.6 }],
    ['changed its speed', { playbackRate: 1.5 }],
  ])('saves a post that took no spot where the reader only %s', async (_, choice) => {
    const view = render(<Site />)
    const feed = videoAt(view.container, 'feed')
    await stream(feed)
    view.rerender(<Site posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    Object.assign(post, choice)
    view.rerender(<Site />)
    expect(feed).toMatchObject(choice)
  })

  it('saves a post that took no spot and played to its end', async () => {
    const view = render(<Site />)
    const feed = videoAt(view.container, 'feed')
    await stream(feed)
    view.rerender(<Site posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    post.currentTime = 120
    set(post, 'ended', true)
    view.rerender(<Site />)
    expect(takePlace(HLS)).toMatchObject({ time: 0 })
  })

  it.each([false, true])(
    'saves nothing from an untouched post, remounted or not (Strict Mode: %s)',
    async (strict) => {
      const view = render(<Site />, { reactStrictMode: strict })
      await stream(videoAt(view.container, 'feed'))
      view.rerender(<Site posts={[HLS]} />)
      await stream(videoAt(view.container, 'post'))
      view.rerender(<Site />)
      view.rerender(<Site posts={[HLS]} />)
      view.rerender(<Site />)
      expect(takePlace(HLS)).toBeUndefined()
    },
  )

  it('starts from 0:00 on a feed video sent back there before its page was left', async () => {
    const view = await watched()
    view.rerender(<Site />)
    expect(view.feed.currentTime).toBe(25)
    set(view.feed, 'readyState', 4)
    view.feed.currentTime = 0
    view.rerender(<Site page="loading" />)
    view.rerender(<Site />)
    await stream(view.feed)
    act(() => {
      view.feed.dispatchEvent(new Event('play'))
    })
    expect(instances.at(-1)!.startLoad).toHaveBeenLastCalledWith(-1)
  })

  it('keeps a start position not applied yet when the page is left', async () => {
    const view = await watched()
    view.rerender(<Site />)
    view.rerender(<Site page="loading" />)
    view.rerender(<Site />)
    // The new source has read nothing, and the element is back at 0:00.
    approach(view.feed.parentElement!)
    await act(async () => {})
    view.rerender(<Site page="loading" />)
    view.rerender(<Site />)
    await stream(view.feed)
    expect(view.feed.currentTime).toBe(25)
  })

  /** The community page's untouched copy of the video, past the watched post. */
  async function atUntouchedCopy() {
    const view = await watched()
    view.rerender(<Site page="loading" />)
    view.rerender(<Site page="community" />)
    await stream(videoAt(view.container, 'community'))
    return view
  }

  it.each([false, true])(
    'gives Home the spot reached on a community page since (post closed first: %s)',
    async (closeFirst) => {
      const view = await atUntouchedCopy()
      videoAt(view.container, 'community').currentTime = 50
      view.rerender(<Site page="community" posts={[T]} />)
      if (closeFirst) view.rerender(<Site page="community" />)

      play.mockClear()
      view.rerender(<Site />)
      await stream(view.feed)
      expect(view.feed.currentTime).toBe(50)
      expect(play).not.toHaveBeenCalled()
    },
  )

  it('stays at 0:00 in a post of an untouched copy that is drawn anew', async () => {
    const view = await atUntouchedCopy()
    view.rerender(<Site page="community" posts={[HLS]} />)
    await stream(videoAt(view.container, 'post'))
    view.rerender(<Site page="community" posts={[HLS]} refresh="?c=1" />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(0)
  })

  it('leaves an untouched copy drawn anew under another post at 0:00 as it closes', async () => {
    const view = await atUntouchedCopy()
    view.rerender(<Site page="community" posts={[T]} />)
    view.rerender(<Site page="community" posts={[T]} refresh="?c=1" />)
    const untouched = videoAt(view.container, 'community')
    await stream(untouched)
    view.rerender(<Site page="community" refresh="?c=1" />)
    expect(untouched.currentTime).toBe(0)
  })

  it('gives Home the post spot when the page between was drawn as the post left', async () => {
    const view = await watched()
    view.rerender(<Site page="community" />)
    view.rerender(<Site />)
    await stream(view.feed)
    expect(view.feed.currentTime).toBe(25)
  })

  it.each([false, true])(
    'takes a newer spot from a page left before Back (Strict Mode: %s)',
    async (strict) => {
      const view = await watched(strict)
      view.rerender(<Site page="loading" />)
      view.rerender(<Site page="community" />)
      view.rerender(<Site />)
      await stream(view.feed)
      expect(view.feed.currentTime).toBe(25)
      view.feed.currentTime = 40
      view.rerender(<Site page="community" />)

      view.rerender(<Site posts={[HLS]} />)
      const post = videoAt(view.container, 'post')
      await stream(post)
      expect(post.currentTime).toBe(40)

      view.rerender(<Site />)
      await stream(view.feed)
      expect(view.feed.currentTime).toBe(40)
    },
  )

  it.each([false, true])(
    'keeps the post spot after Back to the post over a Home drawn anew (Strict Mode: %s)',
    async (strict) => {
      const view = await watched(strict)
      view.rerender(<Site page="loading" />)
      view.rerender(<Site drawn="again" posts={[HLS]} />)
      const post = videoAt(view.container, 'post')
      await stream(post)
      expect(post.currentTime).toBe(25)
    },
  )

  it('keeps the post spot past a copy a comment draws anew under another post', async () => {
    const view = await atUntouchedCopy()
    view.rerender(<Site page="community" posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    post.currentTime = 25
    view.rerender(<Site page="community" posts={[T]} />)
    view.rerender(<Site page="community" posts={[T]} refresh="?c=1" />)
    view.rerender(<Site page="community" posts={[HLS]} refresh="?c=1" />)
    const again = videoAt(view.container, 'post')
    await stream(again)
    expect(again.currentTime).toBe(25)
  })

  it('keeps a feed spot past a comment that draws its page anew under another post', async () => {
    const view = await atUntouchedCopy()
    videoAt(view.container, 'community').currentTime = 10
    view.rerender(<Site page="community" posts={[T]} />)
    view.rerender(<Site page="community" posts={[T]} refresh="?c=1" />)
    view.rerender(<Site page="community" posts={[HLS]} refresh="?c=1" />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(10)
  })

  /** The feed's video: lost at 25s, sent to 0:00 on the MP4, its stream then being rebuilt. */
  async function rebuilding() {
    const view = render(<Site />)
    const feed = videoAt(view.container, 'feed')
    await stream(feed)
    // Its own volume, so that a post takes its place.
    feed.volume = 0.6
    feed.currentTime = 25
    const lose = () =>
      act(() =>
        instances.at(-1)!.handlers.hlsError!(
          'hlsError',
          fatal('networkError', 'manifestLoadError'),
        ),
      )
    lose()
    expect(feed.currentTime).toBe(25)
    set(feed, 'readyState', 4)
    feed.currentTime = 0
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    // A source just set has no data yet.
    set(feed, 'readyState', 0)
    return { ...view, feed, lose }
  }

  it('stays at 0:00 on the MP4 when the rebuilt playlist fails too', async () => {
    const view = await rebuilding()
    view.lose()
    expect(view.feed.getAttribute('src')).toBe(MP4)
    expect(view.feed.currentTime).toBe(0)
  })

  it('hands a post 0:00 before the rebuilt playlist is read', async () => {
    const view = await rebuilding()
    view.rerender(<Site posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(0)
  })

  /** The feed's video at 25s, paused while its lost stream is rebuilt. */
  async function pausedRebuild() {
    const view = render(<Site />)
    const feed = videoAt(view.container, 'feed')
    await stream(feed)
    act(() => {
      set(feed, 'duration', 120)
      feed.dispatchEvent(new Event('durationchange'))
    })
    fireEvent.click(view.getByRole('button', { name: 'Play' }))
    act(() => {
      set(feed, 'paused', true)
      set(feed, 'readyState', 4)
      feed.currentTime = 25
    })
    const lose = () =>
      act(() =>
        instances.at(-1)!.handlers.hlsError!(
          'hlsError',
          fatal('networkError', 'manifestLoadError'),
        ),
      )
    lose()
    await vi.waitFor(() => expect(feed.getAttribute('src')).toBe(MP4))
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await vi.waitFor(() => expect(instances).toHaveLength(2))
    set(feed, 'readyState', 0)
    return { ...view, feed, lose }
  }

  it.each([false, true])(
    'moves the rebuilt clip to 10 with the Seek slider (manifest parsed first: %s)',
    async (parsedFirst) => {
      const view = await pausedRebuild()
      const rebuilt = () => instances.at(-1)!
      if (parsedFirst) {
        act(() => rebuilt().handlers.hlsManifestParsed!('hlsManifestParsed'))
      }
      fireEvent.change(view.getByRole('slider', { name: 'Seek' }), { target: { value: '10' } })
      if (!parsedFirst) {
        act(() => rebuilt().handlers.hlsManifestParsed!('hlsManifestParsed'))
      }
      fireEvent.click(view.getByRole('button', { name: 'Play' }))
      expect(rebuilt().startLoad).toHaveBeenLastCalledWith(10)
      expect(view.feed.currentTime).toBe(10)
    },
  )

  /** Play pressed on the rebuilt stream, whose first segment is still on its way. */
  async function loadingRebuild() {
    const view = await pausedRebuild()
    const rebuilt = instances.at(-1)!
    act(() => rebuilt.handlers.hlsManifestParsed!('hlsManifestParsed'))
    fireEvent.click(view.getByRole('button', { name: 'Play' }))
    expect(rebuilt.startLoad).toHaveBeenLastCalledWith(25)
    return { ...view, rebuilt }
  }

  it('restarts a load with no data yet at 0:00 after 0', async () => {
    const view = await loadingRebuild()
    fireEvent.keyDown(view.feed.closest<HTMLElement>('[role="group"]')!, { key: '0' })
    expect(view.rebuilt.startLoad).toHaveBeenLastCalledWith(0)
    expect(view.feed.currentTime).toBe(0)
  })

  it('leaves the load alone on a move once there is data', async () => {
    const view = await loadingRebuild()
    set(view.feed, 'readyState', 4)
    fireEvent.change(view.getByRole('slider', { name: 'Seek' }), { target: { value: '10' } })
    expect(view.rebuilt.startLoad).toHaveBeenCalledTimes(1)
  })

  it('plays the MP4 from 0:00 after 0 during the rebuild', async () => {
    const view = await pausedRebuild()
    fireEvent.keyDown(view.feed.closest<HTMLElement>('[role="group"]')!, { key: '0' })
    view.lose()
    await vi.waitFor(() => expect(view.feed.getAttribute('src')).toBe(MP4))
    fireEvent.click(view.getByRole('button', { name: 'Play' }))
    expect(view.feed.currentTime).toBe(0)
  })

  it('stays at 0:00 after a comment in the post of an untouched copy, another page and Back', async () => {
    const view = await atUntouchedCopy()
    view.rerender(<Site page="community" posts={[HLS]} />)
    await stream(videoAt(view.container, 'post'))
    view.rerender(<Site page="community" posts={[HLS]} refresh="?c=1" />)
    await stream(videoAt(view.container, 'post'))
    view.rerender(<Site page="loading" refresh="?c=1" />)
    view.rerender(<Site page="community" posts={[HLS]} refresh="?c=1" />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(0)
    view.rerender(<Site page="community" refresh="?c=1" />)
    const copy = videoAt(view.container, 'community')
    await stream(copy)
    expect(copy.currentTime).toBe(0)
  })

  it('keeps the page video at 0:00 once its stream is back, after a profile and Back', async () => {
    const view = await atUntouchedCopy()
    view.rerender(<Site page="community" posts={[HLS]} />)
    await stream(videoAt(view.container, 'post'))
    // A profile: the post and its page are both left.
    view.rerender(<Site page="loading" />)
    view.rerender(<Site page="community" posts={[HLS]} />)
    await stream(videoAt(view.container, 'post'))
    view.rerender(<Site page="community" />)
    const copy = videoAt(view.container, 'community')
    await stream(copy)
    expect(copy.currentTime).toBe(0)
  })

  /** The untouched copy, covered once by another post, then left and shown again under it. */
  async function shownAgainUnderAnotherPost(between?: (copy: HTMLVideoElement) => void) {
    const view = await atUntouchedCopy()
    view.rerender(<Site page="community" posts={[T]} />)
    view.rerender(<Site page="community" />)
    between?.(videoAt(view.container, 'community'))
    view.rerender(<Site page="loading" />)
    view.rerender(<Site page="community" posts={[T]} />)
    view.rerender(<Site page="community" posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    return post
  }

  it('starts at 0:00 from an untouched copy shown again under another post', async () => {
    const post = await shownAgainUnderAnotherPost()
    expect(post.currentTime).toBe(0)
  })

  it('gives a post the spot played on a copy between two other posts', async () => {
    const post = await shownAgainUnderAnotherPost((copy) => {
      copy.currentTime = 10
    })
    expect(post.currentTime).toBe(10)
  })
})
