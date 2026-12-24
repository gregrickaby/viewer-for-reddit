// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

beforeAll(async () => {
  await (await import('@/components/design/media/video-player')).loadVideoControls()
  await (await import('@/components/islands/hls-video-player')).loadHlsEngine()
})

vi.mock('@datadog/browser-logs', () => ({ datadogLogs: { logger: { warn: vi.fn() } } }))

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
  autoLevelCapping: number
  maxAutoLevel: number
  manual: string[]
  picked: number[]
}
const instances: FakeHls[] = []
vi.mock('hls.js', () => {
  class Hls {
    static isSupported = () => true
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
      this.config = config
      instances.push(this)
    }
    on(event: string, handler: Handler) {
      this.handlers[event] = handler
    }
  }
  return { default: Hls }
})

beforeEach(() => {
  instances.length = 0
  observers.length = 0
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  )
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
    if (this.paused) {
      Object.defineProperty(this, 'paused', { configurable: true, value: false })
      this.dispatchEvent(new Event('play'))
    }
    return Promise.resolve()
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    if (this.paused) return
    Object.defineProperty(this, 'paused', { configurable: true, value: true })
    this.dispatchEvent(new Event('pause'))
  })
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const { HlsVideoPlayer } = await import('@/components/islands/hls-video-player')

const HLS = 'https://v.redd.it/x/HLSPlaylist.m3u8'
const MP4 = 'https://v.redd.it/x/CMAF_720.mp4'

const fatal = (type: string, details = 'fragLoadError') => ({ fatal: true, type, details })

const set = (video: HTMLVideoElement, name: 'duration' | 'paused' | 'readyState', value: unknown) =>
  Object.defineProperty(video, name, { configurable: true, value })

async function stream(video: HTMLVideoElement) {
  const before = instances.length
  approach(video.parentElement!)
  await vi.waitFor(() => expect(instances.length).toBeGreaterThan(before))
  act(() => instances.at(-1)!.handlers.hlsManifestParsed!('hlsManifestParsed'))
}

function pressZero(video: HTMLVideoElement) {
  fireEvent.keyDown(video.closest<HTMLElement>('[role="group"]')!, { key: '0' })
}

function pressPlay(view: ReturnType<typeof render>) {
  fireEvent.click(view.getByRole('button', { name: 'Play' }))
}

async function rebuilding() {
  const view = render(
    <HlsVideoPlayer gate={false} hls={HLS} label="A video" mp4Fallback={MP4} preload="metadata" />,
  )
  const video = view.container.querySelector<HTMLVideoElement>('video')!
  await stream(video)
  act(() => {
    set(video, 'duration', 120)
    video.dispatchEvent(new Event('durationchange'))
  })
  pressPlay(view)
  act(() => {
    set(video, 'readyState', 4)
    video.currentTime = 25
  })
  act(() =>
    instances.at(-1)!.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')),
  )
  await vi.waitFor(() => expect(video.getAttribute('src')).toBe(MP4))
  act(() => {
    video.pause()
  })
  await act(async () => {
    window.dispatchEvent(new Event('online'))
  })
  await vi.waitFor(() => expect(instances).toHaveLength(2))
  await act(async () => {})
  set(video, 'readyState', 0)
  return { view, video, rebuilt: instances[1]! }
}

describe('a paused video sent back to 0:00 while its lost stream rebuilds', () => {
  it('plays from 0:00 when 0 is pressed before the rebuilt stream is ready', async () => {
    const { view, video, rebuilt } = await rebuilding()
    pressZero(video)
    act(() => rebuilt.handlers.hlsManifestParsed!('hlsManifestParsed'))
    pressPlay(view)
    expect(rebuilt.startLoad).toHaveBeenLastCalledWith(-1)
    expect(rebuilt.startLoad).toHaveBeenCalledTimes(1)
    expect(video.currentTime).toBe(0)
  })

  it('plays from 0:00 when 0 is pressed after the rebuilt stream is ready', async () => {
    const { view, video, rebuilt } = await rebuilding()
    act(() => rebuilt.handlers.hlsManifestParsed!('hlsManifestParsed'))
    pressZero(video)
    pressPlay(view)
    expect(rebuilt.startLoad).toHaveBeenLastCalledWith(-1)
    expect(rebuilt.startLoad).toHaveBeenCalledTimes(1)
    expect(video.currentTime).toBe(0)
  })

  it('plays from 0:00 when the Seek slider is moved to 0 after ready', async () => {
    const { view, video, rebuilt } = await rebuilding()
    act(() => rebuilt.handlers.hlsManifestParsed!('hlsManifestParsed'))
    const slider = view.getByRole('slider', { name: 'Seek' })
    fireEvent.change(slider, { target: { value: '10' } })
    fireEvent.change(slider, { target: { value: '0' } })
    pressPlay(view)
    expect(rebuilt.startLoad).toHaveBeenLastCalledWith(-1)
    expect(rebuilt.startLoad).toHaveBeenCalledTimes(1)
    expect(video.currentTime).toBe(0)
  })

  it('plays from 25 seconds when the reader does not move the rebuilt stream', async () => {
    const { view, video, rebuilt } = await rebuilding()
    act(() => rebuilt.handlers.hlsManifestParsed!('hlsManifestParsed'))
    pressPlay(view)
    expect(rebuilt.startLoad).toHaveBeenLastCalledWith(25)
    expect(rebuilt.startLoad).toHaveBeenCalledTimes(1)
    expect(video.currentTime).toBe(25)
  })
})
