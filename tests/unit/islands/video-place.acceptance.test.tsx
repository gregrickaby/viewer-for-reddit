// @vitest-environment happy-dom
import { act, cleanup, render, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * A Reddit video started in a feed carries on from the same spot when its post opens over the
 * page, and the feed's video is at the spot reached in the post, paused, when the post closes.
 */

beforeAll(async () => {
  await (await import('@/components/design/media/video-player')).loadVideoControls()
  await (await import('@/components/islands/hls-video-player')).loadHlsEngine()
  await import('@/components/islands/hls-stream')
})

vi.mock('@datadog/browser-logs', () => ({ datadogLogs: { logger: { warn: vi.fn() } } }))

/* The media element, as a browser behaves. happy-dom keeps volume, muted and the speeds itself. */

interface Media {
  currentTime: number
  ended: boolean
  paused: boolean
  readyState: number
}
const media = new WeakMap<HTMLMediaElement, Media>()

function stateOf(element: HTMLMediaElement) {
  let state = media.get(element)
  if (!state) {
    state = { currentTime: 0, ended: false, paused: true, readyState: 0 }
    media.set(element, state)
  }
  return state
}

/** A new source starts the element from the beginning, stopped, at its default speed. */
function newSource(video: HTMLMediaElement) {
  Object.assign(stateOf(video), { currentTime: 0, ended: false, paused: true, readyState: 0 })
  video.playbackRate = video.defaultPlaybackRate
}

for (const name of ['currentTime', 'ended', 'paused', 'readyState'] as const) {
  Object.defineProperty(HTMLMediaElement.prototype, name, {
    configurable: true,
    get(this: HTMLMediaElement) {
      return stateOf(this)[name]
    },
    set(this: HTMLMediaElement, value: never) {
      stateOf(this)[name] = value
    },
  })
}
Object.defineProperty(HTMLMediaElement.prototype, 'duration', {
  configurable: true,
  get(this: HTMLMediaElement) {
    return stateOf(this).readyState > 0 ? 120 : Number.NaN
  },
})

function send(video: HTMLMediaElement, ...types: string[]) {
  for (const type of types) video.dispatchEvent(new Event(type))
}

interface Observer {
  callback: IntersectionObserverCallback
  targets: Set<Element>
}
const observers: Observer[] = []
class FakeObserver {
  observer: Observer
  constructor(callback: IntersectionObserverCallback) {
    this.observer = { callback, targets: new Set() }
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

/** Puts the player around `video` near the viewport and on screen. */
function approach(video: HTMLVideoElement) {
  const target: Element = video.parentElement!
  for (const observer of observers) {
    if (!observer.targets.has(target)) continue
    const entry = { target, isIntersecting: true, intersectionRatio: 1 }
    act(() => observer.callback([entry as IntersectionObserverEntry], {} as IntersectionObserver))
  }
}

/** The videos whose stream has read its playlist. */
const ready = new WeakSet<HTMLMediaElement>()

vi.mock('hls.js', () => {
  class Hls {
    static isSupported = () => true
    static Events = {
      ERROR: 'hlsError',
      FRAG_LOADED: 'hlsFragLoaded',
      MANIFEST_PARSED: 'hlsManifestParsed',
    }
    static ErrorTypes = { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' }
    handlers: Record<string, (event: string) => void> = {}
    video: HTMLVideoElement | null = null
    timer: ReturnType<typeof setTimeout> | undefined
    startLevel = -1
    nextLevel = -1
    autoLevelCapping = -1
    maxAutoLevel = 1
    levels = [{ height: 480 }, { height: 720 }]
    on(event: string, handler: (event: string) => void) {
      this.handlers[event] = handler
    }
    loadSource() {}
    attachMedia(video: HTMLVideoElement) {
      this.video = video
      newSource(video)
      // The playlist arrives a moment later, and the element has its length with it.
      this.timer = setTimeout(() => {
        this.handlers.hlsManifestParsed?.('hlsManifestParsed')
        stateOf(video).readyState = 4
        send(video, 'durationchange', 'loadedmetadata', 'loadeddata', 'canplay')
        ready.add(video)
      }, 0)
    }
    startLoad(position = -1) {
      if (position > 0 && this.video) this.video.currentTime = position
    }
    recoverMediaError() {}
    destroy() {
      clearTimeout(this.timer)
      this.video = null
    }
  }
  return { default: Hls }
})

/** The browser refuses to let the post's video start by itself. */
let postPlayRefused = false

beforeEach(() => {
  observers.length = 0
  postPlayRefused = false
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
      if (args[0] === 'src') newSource(this)
    })
  }
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    if (postPlayRefused && this.closest('[data-post]')) {
      return Promise.reject(new DOMException('play() was refused', 'NotAllowedError'))
    }
    const state = stateOf(this)
    if (state.paused) {
      if (state.ended) Object.assign(state, { currentTime: 0, ended: false })
      state.paused = false
      send(this, 'play', 'playing')
    }
    return Promise.resolve()
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    const state = stateOf(this)
    if (state.paused) return
    state.paused = true
    send(this, 'pause')
  })
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    newSource(this)
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const { HlsVideoPlayer } = await import('@/components/islands/hls-video-player')
const { InPost, useMarkPostOpen } = await import('@/components/islands/post-open')

function Player({ hls, label }: { hls: string; label: string }) {
  return (
    <HlsVideoPlayer gate={false} hls={hls} label={label} mp4Fallback={null} preload="metadata" />
  )
}

function Post({ hls }: { hls: string }) {
  useMarkPostOpen()
  return (
    <div data-post>
      <Player hls={hls} label="In the post" />
    </div>
  )
}

interface PageProps {
  feed: string
  post: string
  open: boolean
}

function Page({ feed, post, open }: PageProps) {
  return (
    <>
      <div data-feed>
        <Player hls={feed} label="In the feed" />
      </div>
      {open ? (
        <InPost value={true}>
          <Post hls={post} />
        </InPost>
      ) : null}
    </>
  )
}

const playlist = (name: string) => `https://v.redd.it/${name}/HLSPlaylist.m3u8`

/** Lets whatever is waiting on a timer or a promise run. */
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 20)))

/** The player comes into view and its stream is ready. */
async function arrive(video: HTMLVideoElement) {
  approach(video)
  await waitFor(() => expect(ready.has(video)).toBe(true))
  await settle()
}

/** The feed on screen, its video ready. */
async function feedPage(feed: string, post = feed) {
  const view = render(<Page feed={feed} open={false} post={post} />)
  const video = view.container.querySelector<HTMLVideoElement>('[data-feed] video')!
  await arrive(video)

  /** Opens the post over the page, and waits for its video to be ready. */
  async function open() {
    view.rerender(<Page feed={feed} open post={post} />)
    const opened = view.container.querySelector<HTMLVideoElement>('[data-post] video')!
    await arrive(opened)
    return opened
  }

  async function close() {
    view.rerender(<Page feed={feed} open={false} post={post} />)
    approach(video)
    await settle()
  }

  return { ...view, feed: video, open, close }
}

const play = (video: HTMLVideoElement) => act(() => video.play())
const pause = (video: HTMLVideoElement) => act(async () => video.pause())

/** The clip gets to `seconds`. */
function reach(video: HTMLVideoElement, seconds: number) {
  act(() => {
    video.currentTime = seconds
    send(video, 'seeking', 'timeupdate', 'seeked')
  })
}

interface Sound {
  muted: boolean
  volume: number
  playbackRate: number
}

/** The reader changes the sound and the speed. */
function choose(video: HTMLVideoElement, { muted, volume, playbackRate }: Sound) {
  act(() => {
    Object.assign(video, { muted, volume, playbackRate })
    send(video, 'volumechange', 'ratechange')
  })
}

const soundOf = ({ muted, volume, playbackRate }: HTMLVideoElement): Sound => ({
  muted,
  volume,
  playbackRate,
})

describe('a video that moves between the feed and its post', () => {
  it('carries on in the post from where it was playing in the feed, and only one plays', async () => {
    const page = await feedPage(playlist('playing'))
    await play(page.feed)
    reach(page.feed, 10)

    const post = await page.open()

    await waitFor(() => expect(post.currentTime).toBe(10))
    await waitFor(() => expect(post.paused).toBe(false))
    expect(page.feed.paused).toBe(true)
  })

  it('stays paused in the post, at the same spot, when the feed video was paused', async () => {
    const page = await feedPage(playlist('paused'))
    await play(page.feed)
    reach(page.feed, 10)
    await pause(page.feed)

    const post = await page.open()

    await waitFor(() => expect(post.currentTime).toBe(10))
    expect(post.paused).toBe(true)
  })

  it('leaves the feed video paused at the spot reached in the post once the post closes', async () => {
    const page = await feedPage(playlist('closing'))
    await play(page.feed)
    reach(page.feed, 10)
    const post = await page.open()
    await play(post)
    reach(post, 25)

    await page.close()

    await waitFor(() => expect(page.feed.currentTime).toBe(25))
    expect(page.feed.paused).toBe(true)
  })

  it('keeps the mute, volume and speed both ways', async () => {
    const page = await feedPage(playlist('sound'))
    await play(page.feed)
    reach(page.feed, 10)
    choose(page.feed, { muted: true, volume: 0.6, playbackRate: 1.5 })

    const post = await page.open()

    await waitFor(() =>
      expect(soundOf(post)).toEqual({ muted: true, volume: 0.6, playbackRate: 1.5 }),
    )
    choose(post, { muted: false, volume: 0.4, playbackRate: 2 })

    await page.close()

    await waitFor(() =>
      expect(soundOf(page.feed)).toEqual({ muted: false, volume: 0.4, playbackRate: 2 }),
    )
  })

  it('shows Play, not an error, when the browser refuses to start the post video', async () => {
    const page = await feedPage(playlist('refused'))
    await play(page.feed)
    reach(page.feed, 10)
    postPlayRefused = true

    const post = await page.open()

    await waitFor(() => expect(post.currentTime).toBe(10))
    expect(post.paused).toBe(true)
    const inPost = within(page.container.querySelector<HTMLElement>('[data-post]')!)
    expect(inPost.getAllByRole('button', { name: 'Play' }).length).toBeGreaterThan(0)
    expect(page.queryByText(/This video cannot be played/)).toBeNull()
  })

  it('carries the spot over when the two addresses differ only in the query', async () => {
    const hls = playlist('query')
    const page = await feedPage(`${hls}?a=1`, `${hls}?a=2`)
    await play(page.feed)
    reach(page.feed, 10)

    const post = await page.open()

    await waitFor(() => expect(post.currentTime).toBe(10))
  })

  it('leaves a different video in the post to start fresh', async () => {
    const page = await feedPage(playlist('one'), playlist('another'))
    await play(page.feed)
    reach(page.feed, 10)
    choose(page.feed, { muted: true, volume: 0.6, playbackRate: 1.5 })

    const post = await page.open()

    expect(post.currentTime).toBe(0)
    expect(post.paused).toBe(true)
    expect(soundOf(post)).toEqual({ muted: false, volume: 0.25, playbackRate: 1 })
  })

  it('does not start playing by itself when the post is opened a second time', async () => {
    const page = await feedPage(playlist('again'))
    await play(page.feed)
    reach(page.feed, 10)
    const first = await page.open()
    await waitFor(() => expect(first.currentTime).toBe(10))
    await waitFor(() => expect(first.paused).toBe(false))
    await page.close()

    const second = await page.open()

    expect(second.paused).toBe(true)
  })

  it('starts at the beginning, stopped, for a post reached by a shared link', async () => {
    const view = render(<Player hls={playlist('shared')} label="Shared" />)
    const video = view.container.querySelector('video')!

    await arrive(video)

    expect(video.currentTime).toBe(0)
    expect(video.paused).toBe(true)
  })
})
