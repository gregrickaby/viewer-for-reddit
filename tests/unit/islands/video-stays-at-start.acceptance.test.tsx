// @vitest-environment happy-dom
import { Activity, useState } from 'react'
import { act, cleanup, render } from '@testing-library/react'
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
const { InPost, useMarkPostOpen } = await import('@/components/islands/post-open')

const HLS = 'https://v.redd.it/x/HLSPlaylist.m3u8'
const MP4 = 'https://v.redd.it/x/CMAF_720.mp4'
const T = 'https://v.redd.it/t/HLSPlaylist.m3u8'

const fatal = (type: string, details = 'fragLoadError') => ({ fatal: true, type, details })

const set = (video: HTMLVideoElement, name: 'ended' | 'paused' | 'readyState', value: unknown) =>
  Object.defineProperty(video, name, { configurable: true, value })

/** A player on a screen, marked so a test can find it. */
function Card({ at, hls = HLS }: { at: string; hls?: string }) {
  return (
    <div data-at={at}>
      <HlsVideoPlayer gate={false} hls={hls} label={at} mp4Fallback={MP4} preload="metadata" />
    </div>
  )
}

/** As `PostStack` is: the component that counts the post holds `InPost`, and comes before the page. */
function Stack({ hls = HLS }: { hls?: string }) {
  useMarkPostOpen()
  return (
    <InPost value>
      <Card at="post" hls={hls} />
    </InPost>
  )
}

/** Home and a community page listing the same video, each kept while hidden, under the posts. */
function Site({
  page = 'home',
  posts = [],
}: {
  page?: 'home' | 'loading' | 'community' | 'profile'
  posts?: string[]
}) {
  const [visited, setVisited] = useState(page === 'community' || page === 'profile')
  if ((page === 'community' || page === 'profile') && !visited) setVisited(true)
  const [visitedProfile, setVisitedProfile] = useState(page === 'profile')
  if (page === 'profile' && !visitedProfile) setVisitedProfile(true)
  return (
    <>
      {posts.map((hls) => (
        <Stack hls={hls} key={hls} />
      ))}
      <Activity mode={page === 'home' ? 'visible' : 'hidden'}>
        <Card at="feed" />
      </Activity>
      {visited ? (
        <Activity mode={page === 'community' ? 'visible' : 'hidden'}>
          <Card at="community" />
        </Activity>
      ) : null}
      {visitedProfile ? (
        <Activity mode={page === 'profile' ? 'visible' : 'hidden'}>
          <div data-at="profile" />
        </Activity>
      ) : null}
    </>
  )
}

const videoAt = (container: HTMLElement, at: string) =>
  container.querySelector<HTMLVideoElement>(`[data-at="${at}"] video`)!

/** Brings `video` near the viewport and reads its playlist. */
async function stream(video: HTMLVideoElement) {
  const before = instances.length
  approach(video.parentElement!)
  await vi.waitFor(() => expect(instances.length).toBeGreaterThan(before))
  act(() => instances.at(-1)!.handlers.hlsManifestParsed!('hlsManifestParsed'))
}

/** Home's video at 10s, and its post open over it, watched to 25s with its own sound and speed. */
async function watched() {
  const view = render(<Site />)
  const feed = videoAt(view.container, 'feed')
  await stream(feed)
  feed.currentTime = 10
  view.rerender(<Site posts={[HLS]} />)
  const post = videoAt(view.container, 'post')
  await stream(post)
  post.currentTime = 25
  Object.assign(post, { volume: 0.6, muted: true, defaultPlaybackRate: 1.5, playbackRate: 1.5 })
  return { ...view, feed }
}

/** The community page's untouched copy of the video, past the watched post. */
async function untouchedCopy() {
  const view = await watched()
  view.rerender(<Site page="loading" />)
  view.rerender(<Site page="community" />)
  await stream(videoAt(view.container, 'community'))
  return view
}

describe('a post over an untouched copy', () => {
  it('stays at 0:00 with default sound and speed after visiting a profile and coming Back', async () => {
    const view = await untouchedCopy()
    view.rerender(<Site page="community" posts={[HLS]} />)
    await stream(videoAt(view.container, 'post'))
    expect(videoAt(view.container, 'post').currentTime).toBe(0)

    view.rerender(<Site page="profile" />)
    view.rerender(<Site page="community" posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(0)
    expect([post.volume, post.muted, post.playbackRate]).toEqual([0.25, false, 1])

    view.rerender(<Site page="community" />)
    expect(videoAt(view.container, 'community').currentTime).toBe(0)
  })

  it.each([
    ['mounts before the first post leaves', [[T], [T, HLS], [HLS]]],
    ['mounts after the first post leaves', [[T], [HLS]]],
    ['was open before, and mounts before the first post leaves', [[HLS], [T], [T, HLS], [HLS]]],
    ['was open before, and mounts after the first post leaves', [[HLS], [T], [HLS]]],
  ])(
    'stays at 0:00 when a link from a different post opens this post, which %s',
    async (_, steps) => {
      const view = await untouchedCopy()
      for (const posts of steps) {
        view.rerender(<Site page="community" posts={posts} />)
        if (posts.length === 1) await stream(videoAt(view.container, 'post'))
      }
      expect(videoAt(view.container, 'post').currentTime).toBe(0)
    },
  )

  it('keeps the place reached in the post after visiting a profile and coming Back', async () => {
    const view = await untouchedCopy()
    view.rerender(<Site page="community" posts={[HLS]} />)
    const played = videoAt(view.container, 'post')
    await stream(played)
    act(() => {
      played.dispatchEvent(new Event('play'))
    })
    played.currentTime = 40

    view.rerender(<Site page="profile" />)
    view.rerender(<Site page="community" posts={[HLS]} />)
    const post = videoAt(view.container, 'post')
    await stream(post)
    expect(post.currentTime).toBe(40)
  })
})

describe('a video sent to 0:00 before its stream is rebuilt', () => {
  it('plays from 0:00 after the connection returns and Play is pressed', async () => {
    const view = await watched()
    view.rerender(<Site />)
    const feed = view.feed
    set(feed, 'readyState', 4)
    feed.currentTime = 0
    act(() =>
      instances[0]!.handlers.hlsError!('hlsError', fatal('networkError', 'manifestLoadError')),
    )
    expect(feed.getAttribute('src')).toBe(MP4)

    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    await vi.waitFor(() => expect(instances).toHaveLength(3))
    const rebuilt = instances[2]!
    expect(rebuilt.attachMedia).toHaveBeenCalledWith(feed)
    act(() => rebuilt.handlers.hlsManifestParsed!('hlsManifestParsed'))
    expect(feed.currentTime).toBe(0)

    play.mockClear()
    act(() => {
      feed.dispatchEvent(new Event('play'))
    })
    expect(rebuilt.startLoad).toHaveBeenLastCalledWith(-1)
    expect(feed.currentTime).toBe(0)
  })
})
