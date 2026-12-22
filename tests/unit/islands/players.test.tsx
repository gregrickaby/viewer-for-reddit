// @vitest-environment happy-dom
import { Activity } from 'react'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { SafeHtml } from '@/lib/view-models'

const warnLog = vi.fn()
vi.mock('@datadog/browser-logs', () => ({ datadogLogs: { logger: { warn: warnLog } } }))

/* A controllable IntersectionObserver: tests decide what is in view. */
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

/** Reports `target` to every observer: near the viewport, and whether it is visible. */
function show(
  target: Element,
  { near = true, ratio = 1 }: { near?: boolean; ratio?: number } = {},
) {
  for (const observer of observers) {
    if (!observer.targets.has(target)) continue
    const attach = observer.options?.rootMargin !== undefined
    const entry = {
      target,
      isIntersecting: attach ? near : ratio > 0,
      intersectionRatio: attach ? 1 : ratio,
    }
    act(() => observer.callback([entry as IntersectionObserverEntry], {} as IntersectionObserver))
  }
}

const hlsInstances: Array<{
  handlers: Record<string, (event: string, data: { fatal: boolean; details: string }) => void>
  destroy: ReturnType<typeof vi.fn>
  loadSource: ReturnType<typeof vi.fn>
  attachMedia: ReturnType<typeof vi.fn>
}> = []
const hlsState = { supported: true }
vi.mock('hls.js', () => {
  class Hls {
    static isSupported = () => hlsState.supported
    static Events = { ERROR: 'hlsError' }
    handlers: Record<string, (event: string, data: { fatal: boolean; details: string }) => void> =
      {}
    destroy = vi.fn()
    loadSource = vi.fn()
    attachMedia = vi.fn()
    constructor() {
      hlsInstances.push(this)
    }
    on(event: string, handler: (event: string, data: { fatal: boolean; details: string }) => void) {
      this.handlers[event] = handler
    }
  }
  return { default: Hls }
})

let reducedMotion = false
beforeEach(() => {
  hlsInstances.length = 0
  hlsState.supported = true
  reducedMotion = false
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: reducedMotion,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (
    this: HTMLMediaElement,
  ) {
    Object.defineProperty(this, 'paused', { value: false, configurable: true })
    this.dispatchEvent(new Event('play'))
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    Object.defineProperty(this, 'paused', { value: true, configurable: true })
    this.dispatchEvent(new Event('pause'))
  })
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const { InlineLoopMotion } = await import('@/components/islands/inline-loop-motion')
const { MAX_ATTACHED, claimAudio, registerPlayer } =
  await import('@/components/islands/player-registry')

const loop = {
  mp4: 'https://i.redd.it/a.mp4',
  width: 480,
  height: 270,
  poster: 'https://i.redd.it/a.jpg',
  label: 'A loop',
}

describe('InlineLoopMotion', () => {
  // happy-dom has no video metadata: each loop reports 480×270 once `loaded`.
  let loaded = true
  const metadata = (value: boolean) => (loaded = value)
  for (const [name, value] of [
    ['videoWidth', 480],
    ['videoHeight', 270],
  ] as const) {
    Object.defineProperty(HTMLVideoElement.prototype, name, {
      configurable: true,
      get: () => (loaded ? value : 0),
    })
  }
  beforeEach(() => metadata(true))

  const block = () => (
    <>
      <div>
        <span data-inline-media>
          <video autoPlay loop muted src={loop.mp4} />
        </span>
      </div>
      <InlineLoopMotion />
    </>
  )

  it('pauses inline loops and shows their controls under reduced motion', () => {
    reducedMotion = true
    const { container } = render(block())
    const video = container.querySelector('video')!
    expect(video.pause).toHaveBeenCalled()
    expect(video.controls).toBe(true)
    expect(video.autoplay).toBe(false)
    show(video.parentElement!, { ratio: 1 })
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled()
  })

  it('leaves them looping otherwise, playing while visible', () => {
    const { container } = render(block())
    const video = container.querySelector('video')!
    expect(HTMLMediaElement.prototype.pause).not.toHaveBeenCalled()
    expect(video.controls).toBe(true)
    show(video.parentElement!, { ratio: 1 })
    expect(video.play).toHaveBeenCalled()
    expect(video.getAttribute('src')).toBe(loop.mp4)
    show(video.parentElement!, { ratio: 0.2 })
    expect(video.pause).toHaveBeenCalled()
  })

  it('unloads a loop once it is far from view, and reloads it on the way back', () => {
    const { container } = render(block())
    const video = container.querySelector('video')!
    // Its box is pinned to the video's own size, so unloading can't change it.
    expect(video.style.inlineSize).toBe('480px')
    expect(video.style.aspectRatio).toBe('480 / 270')
    show(video.parentElement!, { near: false, ratio: 0 })
    expect(video.getAttribute('src')).toBeNull()
    expect(video.load).toHaveBeenCalled()
    show(video.parentElement!, { ratio: 1 })
    expect(video.getAttribute('src')).toBe(loop.mp4)
  })

  it('keeps a loop loaded until its size is known, then pins it', () => {
    metadata(false)
    const { container } = render(block())
    const video = container.querySelector('video')!
    show(video.parentElement!, { near: false, ratio: 0 })
    expect(video.getAttribute('src')).toBe(loop.mp4)
    expect(video.style.aspectRatio).toBe('')

    metadata(true)
    fireEvent(video, new Event('loadedmetadata'))
    expect(video.style.aspectRatio).toBe('480 / 270')
    show(video.parentElement!)
    show(video.parentElement!, { near: false, ratio: 0 })
    expect(video.getAttribute('src')).toBeNull()
  })

  it('pins a loop the server sized to that size, so a tall one is not squashed', () => {
    const { container } = render(
      <>
        <div>
          <span data-inline-media>
            <video autoPlay height="240" loop muted src={loop.mp4} width="135" />
          </span>
        </div>
        <InlineLoopMotion />
      </>,
    )
    const video = container.querySelector('video')!
    expect(video.style.inlineSize).toBe('135px')
    expect(video.style.aspectRatio).toBe('135 / 240')
  })

  it('releases its loops when the block goes away, and picks them up again', () => {
    const { container, rerender } = render(<Activity mode="visible">{block()}</Activity>)
    const video = container.querySelector('video')!
    rerender(<Activity mode="hidden">{block()}</Activity>)
    expect(video.getAttribute('src')).toBeNull()
    rerender(<Activity mode="visible">{block()}</Activity>)
    show(video.parentElement!)
    expect(video.getAttribute('src')).toBe(loop.mp4)
  })
})

describe('player registry', () => {
  it(`keeps at most ${MAX_ATTACHED} players attached, evicting the one seen longest ago`, () => {
    const detached: number[] = []
    const elements = Array.from({ length: MAX_ATTACHED + 1 }, () => document.createElement('div'))
    const cleanups = elements.map((element, index) =>
      registerPlayer(element, { attach: () => {}, detach: () => detached.push(index) }),
    )
    elements.slice(0, MAX_ATTACHED).forEach((element) => show(element, { ratio: 0 }))
    show(elements[MAX_ATTACHED]!)
    expect(detached).toEqual([0])
    cleanups.forEach((cleanup) => cleanup())
  })

  it('waits when every attached player is on screen', () => {
    const attached: number[] = []
    const elements = Array.from({ length: MAX_ATTACHED + 1 }, () => document.createElement('div'))
    const cleanups = elements.map((element, index) =>
      registerPlayer(element, { attach: () => attached.push(index), detach: () => {} }),
    )
    elements.slice(0, MAX_ATTACHED).forEach((element) => show(element))
    show(elements[MAX_ATTACHED]!)
    expect(attached).not.toContain(MAX_ATTACHED)
    // Players without an attach step, and repeat reports, are ignored.
    const passive = document.createElement('div')
    const done = registerPlayer(passive, {})
    show(passive)
    show(elements[0]!)
    done()
    cleanups.forEach((cleanup) => cleanup())
  })

  it('asks only other audible players to pause', () => {
    const [a, b] = [document.createElement('div'), document.createElement('div')]
    const yieldA = vi.fn()
    const cleanups = [registerPlayer(a, { yieldAudio: yieldA }), registerPlayer(b, {})]
    claimAudio(b)
    expect(yieldA).toHaveBeenCalledOnce()
    claimAudio(a)
    expect(yieldA).toHaveBeenCalledOnce()
    cleanups.forEach((cleanup) => cleanup())
  })

  it('unloads players that ask for it once they leave the attach margin', () => {
    const [keep, drop] = [document.createElement('div'), document.createElement('div')]
    const detached: string[] = []
    const cleanups = [
      registerPlayer(keep, { attach: () => {}, detach: () => detached.push('keep') }),
      registerPlayer(
        drop,
        { attach: () => {}, detach: () => detached.push('drop') },
        { attached: true, release: true },
      ),
    ]
    show(keep)
    show(keep, { near: false, ratio: 0 })
    show(drop, { near: false, ratio: 0 })
    show(drop, { near: false, ratio: 0 })
    expect(detached).toEqual(['drop'])
    for (const cleanup of cleanups) cleanup()
  })

  it('ignores reports for elements it no longer tracks', () => {
    const element = document.createElement('div')
    const cleanup = registerPlayer(element, { visibility: vi.fn() })
    const [attach, visibility] = observers.slice(-2)
    cleanup()
    const entry = {
      target: element,
      isIntersecting: true,
      intersectionRatio: 1,
    } as unknown as IntersectionObserverEntry
    expect(() => {
      attach!.callback([entry], {} as IntersectionObserver)
      visibility!.callback([entry], {} as IntersectionObserver)
    }).not.toThrow()
  })
})

describe('a player unloaded to make room', () => {
  const made = () => {
    const attached: number[] = []
    const detached: number[] = []
    const elements = Array.from({ length: MAX_ATTACHED + 1 }, () => document.createElement('div'))
    return { attached, detached, elements }
  }

  it('loads again when it comes into view', () => {
    const { attached, detached, elements } = made()
    const cleanups = elements.map((element, index) =>
      registerPlayer(element, {
        attach: () => attached.push(index),
        detach: () => detached.push(index),
      }),
    )
    elements.slice(0, MAX_ATTACHED).forEach((element) => show(element, { ratio: 0 }))
    show(elements[MAX_ATTACHED]!)
    expect(detached).toEqual([0])
    // It shows without the attach observer saying anything: it never left the margin.
    show(elements[0]!, { near: false })
    expect(attached.at(-1)).toBe(0)
    cleanups.forEach((cleanup) => cleanup())
  })

  it('leaves a playing one alone, and loads the waiting one once there is room', () => {
    const { attached, detached, elements } = made()
    const cleanups = elements.map((element, index) =>
      registerPlayer(element, {
        attach: () => attached.push(index),
        detach: () => detached.push(index),
        playing: () => true,
      }),
    )
    elements.forEach((element) => show(element, { ratio: 0 }))
    expect(detached).toEqual([])
    expect(attached).not.toContain(MAX_ATTACHED)
    cleanups[0]!()
    expect(attached).toContain(MAX_ATTACHED)
    cleanups.slice(1).forEach((cleanup) => cleanup())
  })
})

describe('a loop the reader paused', () => {
  const page = (html: string, key?: number) => (
    <>
      {/* oxlint-disable-next-line react/no-danger -- the markup is the test's own */}
      <div dangerouslySetInnerHTML={{ __html: html }} />
      <InlineLoopMotion key={key} />
    </>
  )
  const markup = '<span><video autoplay loop muted src="https://i.redd.it/a.mp4"></video></span>'

  it('stays paused when it scrolls back into view', () => {
    const { container } = render(page(markup))
    const video = container.querySelector('video')!
    show(video.parentElement!)
    video.pause()
    show(video.parentElement!, { ratio: 0 })
    vi.mocked(video.play).mockClear()
    show(video.parentElement!)
    expect(video.play).not.toHaveBeenCalled()
  })
})

describe('edited HTML', () => {
  it('has its new loops picked up', async () => {
    const { RedditHtml } = await import('@/components/reddit-html')
    const loop = (name: string) =>
      `<span><video autoplay loop muted src="https://i.redd.it/${name}.mp4"></video></span>` as SafeHtml
    const view = render(<RedditHtml html={loop('a')} />)
    view.rerender(<RedditHtml html={loop('b')} />)
    expect(view.container.querySelector('video')!.controls).toBe(true)
  })
})
