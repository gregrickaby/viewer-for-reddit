// @vitest-environment happy-dom

import { Activity, createRef } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  IDLE_MS,
  soundFromVolume,
  statusOf,
  toggleSound,
} from '@/components/design/media/video-chrome'
import { VideoPlayer } from '@/components/design/media/video-player'

beforeAll(async () => {
  await (await import('@/components/design/media/video-player')).loadVideoControls()
})

const media = {
  currentTime: 0,
  duration: 17,
  ended: false,
  muted: false,
  networkState: 1,
  paused: true,
  readyState: 0,
  volume: 1,
}

beforeEach(() => {
  vi.useFakeTimers()
  Object.assign(media, {
    currentTime: 0,
    duration: 17,
    ended: false,
    muted: false,
    networkState: 1,
    paused: true,
    readyState: 0,
    volume: 1,
  })
  const proto = HTMLMediaElement.prototype
  for (const key of [
    'currentTime',
    'duration',
    'ended',
    'muted',
    'networkState',
    'paused',
    'readyState',
    'volume',
  ] as const) {
    vi.spyOn(proto, key, 'get').mockImplementation(() => media[key])
  }
  for (const key of ['currentTime', 'muted', 'volume'] as const) {
    vi.spyOn(proto, key, 'set').mockImplementation(function (this: HTMLMediaElement, value) {
      Object.assign(media, { [key]: value })
      queueMicrotask(() =>
        this.dispatchEvent(new Event(key === 'currentTime' ? 'seeked' : 'volumechange')),
      )
    })
  }
  vi.spyOn(proto, 'play').mockImplementation(function (this: HTMLMediaElement) {
    media.paused = false
    media.ended = false
    this.dispatchEvent(new Event('play'))
    return Promise.resolve()
  })
  vi.spyOn(proto, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    media.paused = true
    this.dispatchEvent(new Event('pause'))
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'fullscreenElement')
  Reflect.deleteProperty(document, 'exitFullscreen')
  Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen')
})

function setup(props: Partial<Parameters<typeof VideoPlayer>[0]> = {}) {
  const view = render(<VideoPlayer label="Waterfall" src="clip.webm" {...props} />)
  const video = view.container.querySelector('video')!
  const controls = view.container.querySelector('[data-faded]')!
  return { ...view, controls, video }
}

function emit(video: HTMLVideoElement, type: string) {
  act(() => {
    video.dispatchEvent(new Event(type))
  })
}

/** Starts the clip the way the big button does, and moves past the idle time. */
function startPlaying(video: HTMLVideoElement) {
  fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  emit(video, 'playing')
  act(() => {
    vi.advanceTimersByTime(IDLE_MS)
  })
}

describe('sound helpers', () => {
  it('mutes a playing sound and keeps its volume', () => {
    expect(toggleSound({ muted: false, volume: 0.6 })).toEqual({ muted: true, volume: 0.6 })
  })

  it('unmutes to the volume it had', () => {
    expect(toggleSound({ muted: true, volume: 0.6 })).toEqual({ muted: false, volume: 0.6 })
  })

  it('brings a silent video back at a quarter volume', () => {
    expect(toggleSound({ muted: true, volume: 0 })).toEqual({ muted: false, volume: 0.25 })
    expect(toggleSound({ muted: false, volume: 0 })).toEqual({ muted: false, volume: 0.25 })
  })

  it('mutes when the slider reaches the bottom, and clamps the range', () => {
    expect(soundFromVolume(0)).toEqual({ muted: true, volume: 0 })
    expect(soundFromVolume(0.3)).toEqual({ muted: false, volume: 0.3 })
    expect(soundFromVolume(7)).toEqual({ muted: false, volume: 1 })
    expect(soundFromVolume(-1)).toEqual({ muted: true, volume: 0 })
  })

  it('reads the clip state from the video', () => {
    expect(statusOf(true, false)).toBe('paused')
    expect(statusOf(false, false)).toBe('playing')
    expect(statusOf(true, true)).toBe('ended')
  })
})

describe('video player', () => {
  it('names the player and shows the big play button until the first play', () => {
    const { video } = setup()
    expect(screen.getByRole('group', { name: 'Waterfall' })).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(media.paused).toBe(false)
    emit(video, 'playing')
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })

  it('never brings the big button back after a pause', () => {
    const { video } = setup()
    startPlaying(video)
    fireEvent.click(video)
    expect(media.paused).toBe(true)
    expect(screen.getAllByRole('button', { name: 'Play' })).toHaveLength(1)
    expect(screen.queryByRole('slider', { name: 'Seek' })).toBeTruthy()
  })

  it('toggles play with a click on the picture, on a touch screen too', () => {
    const { video } = setup()
    startPlaying(video)
    fireEvent.pointerDown(video, { pointerType: 'touch' })
    fireEvent.click(video, { detail: 1 })
    expect(media.paused).toBe(true)
    fireEvent.click(video, { detail: 1 })
    expect(media.paused).toBe(false)
  })

  it('leaves the clip where it was on a double click, and goes fullscreen', () => {
    const { container, video } = setup()
    const sent: unknown[] = []
    const requestFullscreen = vi.fn(function (this: unknown) {
      sent.push(this)
      return Promise.resolve()
    })
    HTMLElement.prototype.requestFullscreen = requestFullscreen
    startPlaying(video)
    fireEvent.click(video, { detail: 1 })
    expect(media.paused).toBe(true)
    fireEvent.click(video, { detail: 2 })
    fireEvent.doubleClick(video)
    expect(media.paused).toBe(false)
    expect(requestFullscreen).toHaveBeenCalledTimes(1)
    expect(sent[0]).toBe(container.firstElementChild)
  })

  it('leaves a clip playing when the big play button is double clicked', () => {
    const { video } = setup()
    const requestFullscreen = vi.fn(() => Promise.resolve())
    HTMLElement.prototype.requestFullscreen = requestFullscreen
    fireEvent.click(screen.getByRole('button', { name: 'Play' }), { detail: 1 })
    emit(video, 'playing')
    fireEvent.click(video, { detail: 2 })
    fireEvent.doubleClick(video)
    expect(media.paused).toBe(false)
    expect(requestFullscreen).toHaveBeenCalledTimes(1)
  })

  it('moves focus to Pause when Enter on the big button starts the clip', () => {
    const { video } = setup()
    const big = screen.getByRole('button', { name: 'Play' })
    big.focus()
    fireEvent.click(big)
    emit(video, 'playing')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Pause' }))
  })

  it('leaves focus alone when the picture starts the clip', () => {
    const { video } = setup()
    fireEvent.click(video)
    emit(video, 'playing')
    expect(document.activeElement).toBe(document.body)
  })

  it('changes only the sound when the speaker is tapped on a playing clip', () => {
    const { video } = setup()
    startPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }))
    expect(media.muted).toBe(true)
    expect(media.paused).toBe(false)
    fireEvent.click(video, { detail: 1 })
    expect(media.paused).toBe(true)
  })

  it('plays an ended clip again from the start', () => {
    const { video } = setup()
    startPlaying(video)
    media.currentTime = 17
    media.paused = true
    media.ended = true
    emit(video, 'ended')
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }))
    expect(media.currentTime).toBe(0)
    expect(media.paused).toBe(false)
  })

  it('reports a replay of an ended clip as a move to the start', () => {
    const onMove = vi.fn()
    const { video } = setup({ onMove })
    startPlaying(video)
    media.currentTime = 17
    media.paused = true
    media.ended = true
    emit(video, 'ended')
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }))
    expect(onMove).toHaveBeenCalledExactlyOnceWith(0)
  })

  it('shows the time from the video, and seeks from the bar', () => {
    const { video } = setup()
    startPlaying(video)
    media.currentTime = 4
    emit(video, 'timeupdate')
    expect(screen.getByText('0:04').textContent).toBe('0:04 / 0:17')
    fireEvent.change(screen.getByRole('slider', { name: 'Seek' }), { target: { value: '12' } })
    expect(media.currentTime).toBe(12)
    expect(screen.getByRole('slider', { name: 'Seek' }).getAttribute('aria-valuetext')).toBe(
      '12 seconds of 17 seconds',
    )
  })

  it('ignores a seek before the length is known', () => {
    media.duration = Number.NaN
    const { video } = setup()
    startPlaying(video)
    fireEvent.change(screen.getByRole('slider', { name: 'Seek' }), { target: { value: '1' } })
    expect(media.currentTime).toBe(0)
  })

  it('updates the time on every frame while a short clip plays', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
      frames.push(callback),
    )
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    const { video } = setup()
    startPlaying(video)
    media.currentTime = 2.5
    act(() => frames.at(-1)?.(1000))
    expect(screen.getByText('0:02')).toBeTruthy()
    media.currentTime = 3.1
    act(() => frames.at(-1)?.(1010))
    expect(screen.getByText('0:02')).toBeTruthy()
    act(() => frames.at(-1)?.(1100))
    expect(screen.getByText('0:03')).toBeTruthy()
  })

  it('mutes and unmutes with the speaker, and restores a quarter volume from silence', async () => {
    const { video } = setup()
    expect(media.volume).toBe(0.25)
    media.volume = 0.6
    emit(video, 'volumechange')
    startPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }))
    expect(media.muted).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }))
    expect(media.muted).toBe(false)
    fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '0' } })
    expect(media.muted).toBe(true)
    expect(media.volume).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }))
    expect(media.muted).toBe(false)
    expect(media.volume).toBe(0.25)
  })

  it('starts muted when asked', async () => {
    const { video } = setup({ initialMuted: true })
    await act(async () => {})
    emit(video, 'volumechange')
    expect(media.muted).toBe(true)
    startPlaying(video)
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeTruthy()
  })

  it('gives its owner the video element', () => {
    const ref = createRef<HTMLVideoElement>()
    const { video } = setup({ videoRef: ref })
    expect(ref.current).toBe(video)
  })

  it('attaches a callback ref once, and follows a changed ref', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender, video } = setup({ videoRef: first })
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    emit(video, 'playing')
    emit(video, 'timeupdate')
    expect(first.mock.calls).toEqual([[video]])
    rerender(<VideoPlayer label="Waterfall" src="clip.webm" videoRef={second} />)
    expect(first).toHaveBeenLastCalledWith(null)
    expect(second.mock.calls).toEqual([[video]])
  })

  it('shows Play again when the source is replaced under a playing clip', () => {
    const { video } = setup()
    startPlaying(video)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    media.paused = true
    media.currentTime = 0
    emit(video, 'emptied')
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('pauses when a source fails to load, even though the error is on the source', () => {
    const { video } = setup({ children: <source src="bad.webm" type="video/webm" /> })
    startPlaying(video)
    const source = video.querySelector('source')!
    act(() => {
      source.dispatchEvent(new Event('error'))
    })
    expect(media.paused).toBe(true)
    expect(screen.getByRole('alert').textContent).toBe('This video cannot be played.')
  })

  it('pauses when play() is rejected for a reason other than an interruption', async () => {
    const { video } = setup()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      media.paused = false
      this.dispatchEvent(new Event('play'))
      return Promise.reject(new DOMException('no', 'NotSupportedError'))
    })
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    await act(async () => {})
    expect(media.paused).toBe(true)
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      media.paused = false
      this.dispatchEvent(new Event('play'))
      return Promise.reject(new DOMException('interrupted', 'AbortError'))
    })
    fireEvent.click(video)
    await act(async () => {})
    expect(media.paused).toBe(false)
  })

  it('pauses when the page is hidden, and keeps the sound and position when it returns', async () => {
    const view = render(
      <Activity mode="visible">
        <VideoPlayer initialMuted label="Waterfall" src="clip.webm" />
      </Activity>,
    )
    const video = view.container.querySelector('video')!
    await act(async () => {})
    startPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }))
    media.currentTime = 2
    emit(video, 'timeupdate')
    await act(async () => {})
    view.rerender(
      <Activity mode="hidden">
        <VideoPlayer initialMuted label="Waterfall" src="clip.webm" />
      </Activity>,
    )
    expect(media.paused).toBe(true)
    view.rerender(
      <Activity mode="visible">
        <VideoPlayer initialMuted label="Waterfall" src="clip.webm" />
      </Activity>,
    )
    await act(async () => {})
    expect(media.muted).toBe(false)
    expect(media.currentTime).toBe(2)
    expect(media.paused).toBe(true)
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('reloads a source that failed without an error event, then plays', async () => {
    const calls: string[] = []
    const { video } = setup({
      children: <source src="bad.webm" type="video/webm" />,
      src: undefined,
    })
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {
      calls.push('load')
    })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      calls.push('play')
      media.paused = false
      this.dispatchEvent(new Event('play'))
      return new Promise(() => {})
    })
    media.networkState = 3
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    await act(async () => {})
    expect(calls).toEqual(['load', 'play'])
    expect(video.querySelector('[data-error]')).toBeNull()
  })

  it('shows the message where the big button was when a source fails before the first play', () => {
    const { container, video } = setup({
      children: <source src="bad.webm" type="video/webm" />,
      src: undefined,
    })
    media.networkState = 3
    act(() => {
      video.querySelector('source')!.dispatchEvent(new Event('error'))
    })
    expect(container.querySelector('[data-error]')!.textContent).toBe(
      'This video cannot be played.',
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(media.paused).toBe(true)
  })

  it('leaves a source it does not own alone: no load() on Play, none after an error', () => {
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    const { video } = setup({ ownsReload: true, src: undefined })
    media.networkState = 3
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    Object.defineProperty(video, 'error', { configurable: true, value: { code: 2 } })
    act(() => {
      video.dispatchEvent(new Event('error'))
      vi.advanceTimersByTime(10_000)
    })
    expect(load).not.toHaveBeenCalled()
    expect(video.parentElement!.querySelector('[data-error]')).toBeNull()
  })

  it('takes errors back once the owner lets go of the source', () => {
    const { rerender, video } = setup({ ownsReload: true, src: undefined })
    rerender(<VideoPlayer label="Waterfall" src="clip.mp4" />)
    Object.defineProperty(video, 'error', { configurable: true, value: { code: 4 } })
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
    expect(video.parentElement!.querySelector('[data-error]')).not.toBeNull()
  })

  it('does not reload a source that is loading', () => {
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    setup()
    load.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(load).not.toHaveBeenCalled()
  })

  it('ignores an error from a source that has a fallback after it', () => {
    const { video } = setup({
      children: (
        <>
          <source src="first.webm" type="video/webm" />
          <source src="second.mp4" type="video/mp4" />
        </>
      ),
      src: undefined,
    })
    startPlaying(video)
    const [first] = video.querySelectorAll('source')
    act(() => {
      first!.dispatchEvent(new Event('error'))
    })
    expect(media.paused).toBe(false)
    act(() => {
      video.querySelectorAll('source')[1]!.dispatchEvent(new Event('error'))
    })
    expect(media.paused).toBe(true)
  })

  it('pauses when the video itself fails', () => {
    const { video } = setup()
    startPlaying(video)
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
    expect(media.paused).toBe(true)
  })

  it('fades again after the page comes back from hidden mid-drag', async () => {
    const tree = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <VideoPlayer label="Waterfall" src="clip.webm" />
      </Activity>
    )
    const view = render(tree('visible'))
    const video = view.container.querySelector('video')!
    startPlaying(video)
    const bar = screen.getByRole('button', { name: 'Pause' }).closest('div')!.parentElement!
    fireEvent.pointerEnter(bar)
    fireEvent.pointerDown(screen.getByRole('slider', { name: 'Seek' }))
    view.rerender(tree('hidden'))
    view.rerender(tree('visible'))
    const controls = view.container.querySelector('[data-faded]')!
    expect(controls.getAttribute('data-faded')).toBe('false')
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    emit(video, 'playing')
    fireEvent.pointerMove(video)
    act(() => {
      vi.advanceTimersByTime(IDLE_MS)
    })
    expect(controls.getAttribute('data-faded')).toBe('true')
  })

  it('leaves fullscreen when the page is hidden, and reads the screen again on return', () => {
    const tree = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <VideoPlayer label="Waterfall" src="clip.webm" />
      </Activity>
    )
    const view = render(tree('visible'))
    const video = view.container.querySelector('video')!
    startPlaying(video)
    const exitFullscreen = vi.fn(() => Promise.resolve())
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exitFullscreen })
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: view.container.firstElementChild,
    })
    act(() => {
      document.dispatchEvent(new Event('fullscreenchange'))
    })
    expect(screen.getByRole('button', { name: 'Exit fullscreen' })).toBeTruthy()
    view.rerender(tree('hidden'))
    expect(exitFullscreen).toHaveBeenCalledTimes(1)
    Reflect.deleteProperty(document, 'fullscreenElement')
    view.rerender(tree('visible'))
    expect(screen.getByRole('button', { name: 'Enter fullscreen' })).toBeTruthy()
  })

  it('moves focus to Pause when the owner starts the clip while the big button has focus', () => {
    const { video } = setup()
    screen.getByRole('button', { name: 'Play' }).focus()
    act(() => {
      void video.play()
    })
    emit(video, 'playing')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Pause' }))
  })

  it('still undoes the first click of a slow double click', () => {
    const { video } = setup()
    HTMLElement.prototype.requestFullscreen = vi.fn(() => Promise.resolve())
    startPlaying(video)
    fireEvent.click(video, { detail: 1 })
    expect(media.paused).toBe(true)
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    fireEvent.click(video, { detail: 2 })
    fireEvent.doubleClick(video)
    expect(media.paused).toBe(false)
  })

  it('names the volume slider as vertical', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(screen.getByLabelText('Volume').getAttribute('aria-orientation')).toBe('vertical')
  })

  describe('a finger on the speaker', () => {
    it('toggles the sound and changes nothing else on screen', () => {
      const { controls, video } = setup()
      startPlaying(video)
      const bar = screen.getByRole('button', { name: 'Pause' }).closest('div')!.parentElement!
      const group = screen.getByRole('button', { name: 'Mute' }).parentElement!
      const speaker = screen.getByRole('button', { name: 'Mute' })
      for (const [target, type] of [
        [bar, 'pointerEnter'],
        [group, 'pointerEnter'],
        [speaker, 'pointerDown'],
        [speaker, 'pointerUp'],
        [bar, 'pointerLeave'],
        [group, 'pointerLeave'],
      ] as const) {
        fireEvent[type](target, { pointerType: 'touch' })
        expect(controls.getAttribute('data-faded')).toBe('true')
      }
      fireEvent.focusIn(speaker)
      expect(controls.getAttribute('data-faded')).toBe('true')
      fireEvent.click(speaker)
      expect(media.muted).toBe(true)
      expect(media.paused).toBe(false)
      expect(controls.getAttribute('data-faded')).toBe('true')
      expect(controls.querySelector('[data-open]')!.getAttribute('data-open')).toBe('false')
    })
  })

  describe('idle timer', () => {
    it('fades the controls 1500 ms after the last move, only while playing', () => {
      const { controls, video } = setup()
      startPlaying(video)
      expect(controls.getAttribute('data-faded')).toBe('true')
      fireEvent.pointerMove(video)
      expect(controls.getAttribute('data-faded')).toBe('false')
      act(() => {
        vi.advanceTimersByTime(IDLE_MS - 1)
      })
      expect(controls.getAttribute('data-faded')).toBe('false')
      act(() => {
        vi.advanceTimersByTime(1)
      })
      expect(controls.getAttribute('data-faded')).toBe('true')
    })

    it('restarts the timer on a move, but no more than every 150 ms', () => {
      const { controls, video } = setup()
      startPlaying(video)
      fireEvent.pointerMove(video)
      act(() => {
        vi.advanceTimersByTime(100)
      })
      fireEvent.pointerMove(video)
      act(() => {
        vi.advanceTimersByTime(IDLE_MS - 101)
      })
      expect(controls.getAttribute('data-faded')).toBe('false')
      act(() => {
        vi.advanceTimersByTime(1)
      })
      expect(controls.getAttribute('data-faded')).toBe('true')
      act(() => {
        vi.advanceTimersByTime(1000)
      })
      fireEvent.pointerMove(video)
      act(() => {
        vi.advanceTimersByTime(1000)
      })
      fireEvent.pointerMove(video)
      act(() => {
        vi.advanceTimersByTime(IDLE_MS - 1)
      })
      expect(controls.getAttribute('data-faded')).toBe('false')
    })

    it('hides at once when the mouse leaves, but not when a finger lifts', () => {
      const { container, controls, video } = setup()
      startPlaying(video)
      const root = container.firstElementChild!
      fireEvent.pointerEnter(root)
      expect(controls.getAttribute('data-faded')).toBe('false')
      fireEvent.pointerLeave(root, { pointerType: 'touch' })
      expect(controls.getAttribute('data-faded')).toBe('false')
      fireEvent.pointerLeave(root, { pointerType: 'mouse' })
      expect(controls.getAttribute('data-faded')).toBe('true')
    })

    it('does not unhide the bar for a touch, so a tap lands on the picture', () => {
      const { controls, video } = setup()
      startPlaying(video)
      const root = controls.parentElement!
      fireEvent.pointerEnter(root, { pointerType: 'touch' })
      fireEvent.pointerDown(video, { pointerType: 'touch' })
      fireEvent.pointerMove(video, { pointerType: 'touch' })
      expect(controls.getAttribute('data-faded')).toBe('true')
      fireEvent.click(video, { detail: 1 })
      expect(media.paused).toBe(true)
      fireEvent.click(video, { detail: 1 })
      expect(media.paused).toBe(false)
      expect(controls.getAttribute('data-faded')).toBe('false')
    })

    it('stays up while the progress bar is dragged out of the player, and fades after', () => {
      const { container, controls, video } = setup()
      startPlaying(video)
      const root = container.firstElementChild!
      const seek = screen.getByRole('slider', { name: 'Seek' })
      fireEvent.pointerDown(seek)
      fireEvent.pointerLeave(root, { pointerType: 'mouse' })
      expect(controls.getAttribute('data-faded')).toBe('false')
      fireEvent.pointerUp(seek)
      act(() => {
        vi.advanceTimersByTime(IDLE_MS)
      })
      expect(controls.getAttribute('data-faded')).toBe('true')
    })

    it('fades after a finger taps, even if a mouse was last left over the bar', () => {
      const { controls, video } = setup()
      startPlaying(video)
      const bar = screen.getByRole('button', { name: 'Pause' }).closest('div')!.parentElement!
      fireEvent.pointerEnter(bar, { pointerType: 'mouse' })
      fireEvent.pointerDown(video, { pointerType: 'touch' })
      fireEvent.click(video, { detail: 1 })
      fireEvent.pointerDown(video, { pointerType: 'touch' })
      fireEvent.click(video, { detail: 1 })
      expect(media.paused).toBe(false)
      expect(controls.getAttribute('data-faded')).toBe('false')
      act(() => {
        vi.advanceTimersByTime(IDLE_MS)
      })
      expect(controls.getAttribute('data-faded')).toBe('true')
    })

    it('keeps the controls while paused', () => {
      const { container, controls, video } = setup()
      startPlaying(video)
      fireEvent.click(video)
      fireEvent.pointerLeave(container.firstElementChild!, { pointerType: 'mouse' })
      expect(controls.getAttribute('data-faded')).toBe('false')
    })

    it('keeps the controls while the pointer is on the bar, and starts the timer when it leaves', () => {
      const { controls, video } = setup()
      startPlaying(video)
      const bar = screen.getByRole('button', { name: 'Pause' }).closest('div')!.parentElement!
      fireEvent.pointerEnter(bar)
      act(() => {
        vi.advanceTimersByTime(IDLE_MS * 3)
      })
      expect(controls.getAttribute('data-faded')).toBe('false')
      fireEvent.pointerLeave(bar)
      act(() => {
        vi.advanceTimersByTime(IDLE_MS)
      })
      expect(controls.getAttribute('data-faded')).toBe('true')
    })

    it('keeps the controls while the progress bar is dragged', () => {
      const { controls, video } = setup()
      startPlaying(video)
      const seek = screen.getByRole('slider', { name: 'Seek' })
      fireEvent.pointerDown(seek)
      fireEvent.pointerMove(video)
      act(() => {
        vi.advanceTimersByTime(IDLE_MS * 3)
      })
      expect(controls.getAttribute('data-faded')).toBe('false')
      fireEvent.pointerUp(seek)
      act(() => {
        vi.advanceTimersByTime(IDLE_MS)
      })
      expect(controls.getAttribute('data-faded')).toBe('true')
    })

    it('brings the controls back on a key press and on focus', () => {
      const { controls, video } = setup()
      startPlaying(video)
      fireEvent.keyDown(screen.getByRole('button', { name: 'Mute' }), { key: 'Tab' })
      expect(controls.getAttribute('data-faded')).toBe('false')
      act(() => {
        vi.advanceTimersByTime(IDLE_MS)
      })
      expect(controls.getAttribute('data-faded')).toBe('true')
      const pause = screen.getByRole('button', { name: 'Pause' })
      pause.focus()
      fireEvent.focusIn(pause)
      expect(controls.getAttribute('data-faded')).toBe('false')
    })

    it('keeps the volume pop-up open while its slider is dragged away from it', () => {
      const { container, video } = setup()
      startPlaying(video)
      const group = screen.getByRole('button', { name: 'Mute' }).parentElement!
      const popup = () => container.querySelector('[data-open]')!.getAttribute('data-open')
      fireEvent.pointerEnter(group, { pointerType: 'mouse' })
      expect(popup()).toBe('true')
      const slider = screen.getByRole('slider', { name: 'Volume' })
      fireEvent.pointerDown(slider)
      fireEvent.pointerLeave(group, { pointerType: 'mouse' })
      expect(popup()).toBe('true')
      fireEvent.pointerUp(slider)
      expect(popup()).toBe('false')
      fireEvent.pointerEnter(group, { pointerType: 'mouse' })
      fireEvent.pointerLeave(group, { pointerType: 'mouse' })
      expect(popup()).toBe('false')
    })
  })

  describe('fullscreen', () => {
    it('asks the player to fill the screen, and follows the change', () => {
      const { container, video } = setup()
      const requestFullscreen = vi.fn(() => Promise.resolve())
      HTMLElement.prototype.requestFullscreen = requestFullscreen
      startPlaying(video)
      fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }))
      expect(requestFullscreen).toHaveBeenCalledTimes(1)
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        value: container.firstElementChild,
      })
      const exitFullscreen = vi.fn(() => Promise.resolve())
      Object.defineProperty(document, 'exitFullscreen', {
        configurable: true,
        value: exitFullscreen,
      })
      act(() => {
        document.dispatchEvent(new Event('fullscreenchange'))
      })
      fireEvent.click(screen.getByRole('button', { name: 'Exit fullscreen' }))
      expect(exitFullscreen).toHaveBeenCalledTimes(1)
    })

    it('falls back to the video player on a phone that cannot fullscreen an element', () => {
      const { video } = setup()
      const enter = vi.fn()
      Object.assign(video, { webkitEnterFullscreen: enter })
      startPlaying(video)
      fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }))
      expect(enter).toHaveBeenCalledTimes(1)
    })

    it('does nothing when neither is there', () => {
      const { video } = setup()
      startPlaying(video)
      fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }))
      expect(screen.getByRole('button', { name: 'Enter fullscreen' })).toBeTruthy()
    })
  })

  describe('settings menu', () => {
    function openSettings() {
      fireEvent.click(screen.getByRole('button', { name: 'Settings' }), { detail: 1 })
    }

    function chooseSpeed(name: string) {
      openSettings()
      fireEvent.click(screen.getByRole('menuitem', { name: /Playback speed/ }))
      fireEvent.click(screen.getByRole('menuitemradio', { name: name }))
    }

    it('has a gear that offers the speed, and no quality row without qualities', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      expect(screen.getByRole('menuitem', { name: /Playback speed/ }).textContent).toContain('1x')
      expect(screen.queryByRole('menuitem', { name: /Video quality/ })).toBeNull()
    })

    it('plays at the chosen speed, and keeps it across a reload, a loop and a replay', () => {
      const { video } = setup()
      startPlaying(video)
      chooseSpeed('1.5x')
      expect(video.playbackRate).toBe(1.5)
      expect(video.defaultPlaybackRate).toBe(1.5)
      // A new source resets the element to its default speed, which was set to follow.
      video.playbackRate = video.defaultPlaybackRate
      emit(video, 'loadstart')
      emit(video, 'emptied')
      expect(video.playbackRate).toBe(1.5)
      media.ended = true
      media.paused = true
      emit(video, 'ended')
      fireEvent.click(screen.getByRole('button', { name: 'Replay' }))
      expect(video.playbackRate).toBe(1.5)
      openSettings()
      expect(screen.getByRole('menuitem', { name: /Playback speed/ }).textContent).toContain('1.5x')
    })

    it('offers the qualities it is given, and tells its owner the choice', () => {
      const onQualityChange = vi.fn()
      const { video } = setup({
        onQualityChange,
        qualities: ['480p', '1080p'],
        quality: '1080p',
      })
      startPlaying(video)
      openSettings()
      expect(screen.getByRole('menuitem', { name: /Video quality/ }).textContent).toContain('1080p')
      fireEvent.click(screen.getByRole('menuitem', { name: /Video quality/ }))
      fireEvent.click(screen.getByRole('menuitemradio', { name: '480p' }))
      expect(onQualityChange).toHaveBeenCalledWith('480p')
    })

    it('leaves the quality out on a phone with no mouse', () => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        addEventListener: () => {},
        matches: query.includes('any-pointer: coarse'),
        removeEventListener: () => {},
      }))
      try {
        const { video } = setup({ qualities: ['480p', '1080p'] })
        startPlaying(video)
        openSettings()
        expect(screen.queryByRole('menuitem', { name: /Video quality/ })).toBeNull()
        expect(screen.getByRole('menuitem', { name: /Playback speed/ })).toBeTruthy()
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('keeps the controls up while the menu is open, and fades them 1500 ms after it closes', () => {
      const { controls, video } = setup()
      startPlaying(video)
      expect(controls.getAttribute('data-faded')).toBe('true')
      fireEvent.pointerMove(video)
      openSettings()
      act(() => {
        vi.advanceTimersByTime(IDLE_MS * 3)
      })
      expect(controls.getAttribute('data-faded')).toBe('false')
      fireEvent.pointerLeave(controls.parentElement!, { pointerType: 'mouse' })
      expect(controls.getAttribute('data-faded')).toBe('false')
      openSettings()
      expect(screen.queryByRole('menu')).toBeNull()
      act(() => {
        vi.advanceTimersByTime(IDLE_MS - 1)
      })
      expect(controls.getAttribute('data-faded')).toBe('false')
      act(() => {
        vi.advanceTimersByTime(1)
      })
      expect(controls.getAttribute('data-faded')).toBe('true')
    })

    it('closes on a tap on the picture without pausing it, however long the press lasts', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      fireEvent.pointerDown(video, { pointerType: 'touch' })
      expect(screen.queryByRole('menu')).toBeNull()
      act(() => {
        vi.advanceTimersByTime(5000)
      })
      fireEvent.click(video, { detail: 1 })
      expect(media.paused).toBe(false)
      fireEvent.click(video, { detail: 1 })
      expect(media.paused).toBe(true)
    })

    it('lets the picture have its click after a press that became a scroll', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      fireEvent.pointerDown(video, { pointerType: 'touch' })
      fireEvent.pointerCancel(video, { pointerType: 'touch' })
      fireEvent.click(video, { detail: 1 })
      expect(media.paused).toBe(true)
    })

    it('lets the picture have its click after a right click that opened no click', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      fireEvent.pointerDown(video, { button: 2, pointerType: 'mouse' })
      fireEvent.pointerDown(video, { button: 0, pointerType: 'mouse' })
      fireEvent.click(video, { detail: 1 })
      expect(media.paused).toBe(true)
    })

    it('lets a press outside the player close the menu and change nothing else', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      fireEvent.pointerDown(document.body)
      expect(screen.queryByRole('menu')).toBeNull()
      fireEvent.click(video, { detail: 1 })
      expect(media.paused).toBe(true)
    })

    it('does not count the click that ends a press on the picture as a first click of a double click', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      fireEvent.pointerDown(video, { pointerType: 'mouse' })
      fireEvent.click(video, { detail: 1 })
      fireEvent.doubleClick(video)
      expect(media.paused).toBe(false)
    })

    it('forgets a click on the picture when the menu opens, so a later double click leaves playback alone', () => {
      const { video } = setup()
      startPlaying(video)
      fireEvent.click(video, { detail: 1 })
      expect(media.paused).toBe(true)
      fireEvent.keyDown(screen.getByRole('button', { name: 'Settings' }), { key: 'ArrowDown' })
      expect(screen.getByRole('menu')).toBeTruthy()
      fireEvent.doubleClick(video)
      expect(media.paused).toBe(true)
    })

    it('fades the controls after a choice made with the mouse, even if the bar never saw the pointer leave', () => {
      const { controls, video } = setup()
      startPlaying(video)
      fireEvent.pointerMove(video)
      const bar = screen.getByRole('button', { name: 'Pause' }).parentElement!.parentElement!
      fireEvent.pointerEnter(bar, { pointerType: 'mouse' })
      openSettings()
      fireEvent.click(screen.getByRole('menuitem', { name: /Playback speed/ }))
      fireEvent.click(screen.getByRole('menuitemradio', { name: '2x' }))
      act(() => {
        vi.advanceTimersByTime(IDLE_MS)
      })
      expect(controls.getAttribute('data-faded')).toBe('true')
    })

    it('holds the controls up again when the pointer moves over the bar after that', () => {
      const { controls, video } = setup()
      startPlaying(video)
      const bar = screen.getByRole('button', { name: 'Pause' }).parentElement!.parentElement!
      openSettings()
      openSettings()
      fireEvent.pointerMove(bar, { pointerType: 'mouse' })
      act(() => {
        vi.advanceTimersByTime(IDLE_MS * 3)
      })
      expect(controls.getAttribute('data-faded')).toBe('false')
    })

    it('shows a speed that something else set, and keeps it through a reload', () => {
      const { video } = setup()
      startPlaying(video)
      video.playbackRate = 1.25
      emit(video, 'ratechange')
      openSettings()
      expect(screen.getByRole('menuitem', { name: /Playback speed/ }).textContent).toContain(
        '1.25x',
      )
      expect(video.defaultPlaybackRate).toBe(1.25)
      // A reload sets the rate to the default, which is kept equal to the reader's speed.
      emit(video, 'loadstart')
      emit(video, 'emptied')
      video.playbackRate = video.defaultPlaybackRate
      emit(video, 'ratechange')
      expect(video.playbackRate).toBe(1.25)
      expect(screen.getByRole('menuitem', { name: /Playback speed/ }).textContent).toContain(
        '1.25x',
      )
      // With preload none nothing more loads until the first play: a speed set now still counts.
      video.playbackRate = 2
      emit(video, 'ratechange')
      expect(screen.getByRole('menuitem', { name: /Playback speed/ }).textContent).toContain('2x')
      expect(video.defaultPlaybackRate).toBe(2)
    })

    it('shows a speed and mute whose events a new source dropped', () => {
      const { video } = setup()
      startPlaying(video)
      // A source set right after them takes their `ratechange` and `volumechange` with it.
      video.defaultPlaybackRate = 1.5
      video.playbackRate = 1.5
      video.muted = true
      emit(video, 'loadstart')
      expect(screen.getByRole('button', { name: 'Unmute' })).toBeTruthy()
      openSettings()
      expect(screen.getByRole('menuitem', { name: /Playback speed/ }).textContent).toContain('1.5x')
    })

    it('keeps Escape from reaching the page behind the player', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      const behind = vi.fn()
      document.addEventListener('keydown', behind)
      fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
      document.removeEventListener('keydown', behind)
      expect(behind).not.toHaveBeenCalled()
      expect(screen.queryByRole('menu')).toBeNull()
    })

    it('closes the volume pop-up when it opens, and the menu when the pop-up opens', () => {
      const { controls, video } = setup()
      startPlaying(video)
      const volume = screen.getByRole('button', { name: 'Mute' }).parentElement!
      const popup = () => controls.querySelector('[data-open]')!.getAttribute('data-open')
      fireEvent.pointerEnter(volume, { pointerType: 'mouse' })
      expect(popup()).toBe('true')
      openSettings()
      expect(popup()).toBe('false')
      expect(screen.getByRole('menu')).toBeTruthy()
      fireEvent.pointerEnter(volume, { pointerType: 'mouse' })
      expect(popup()).toBe('true')
      expect(screen.queryByRole('menu')).toBeNull()
    })

    it('stays open when the video ends, and keeps working', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      media.ended = true
      media.paused = true
      emit(video, 'ended')
      expect(screen.getByRole('menu')).toBeTruthy()
      fireEvent.click(screen.getByRole('menuitem', { name: /Playback speed/ }))
      fireEvent.click(screen.getByRole('menuitemradio', { name: '2x' }))
      expect(video.playbackRate).toBe(2)
    })

    it('closes when the source fails, with the rest of the controls', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      emit(video, 'error')
      expect(screen.queryByRole('menu')).toBeNull()
      expect(screen.getByRole('alert')).toBeTruthy()
    })

    it('closes when the page is hidden, and comes back closed', async () => {
      const element = () => (
        <Activity mode="visible">
          <VideoPlayer label="Waterfall" src="clip.webm" />
        </Activity>
      )
      const view = render(element())
      await act(async () => {})
      startPlaying(view.container.querySelector('video')!)
      openSettings()
      expect(screen.getByRole('menu')).toBeTruthy()
      view.rerender(
        <Activity mode="hidden">
          <VideoPlayer label="Waterfall" src="clip.webm" />
        </Activity>,
      )
      view.rerender(element())
      await act(async () => {})
      expect(screen.queryByRole('menu')).toBeNull()
    })

    it('leaves no listeners behind when it is removed with the menu open', () => {
      const view = setup()
      startPlaying(view.video)
      openSettings()
      view.unmount()
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Escape' })
      document.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
    })

    describe('in fullscreen', () => {
      function keyboard() {
        const lock = vi.fn(() => Promise.resolve())
        const unlock = vi.fn()
        Object.defineProperty(navigator, 'keyboard', {
          configurable: true,
          value: { lock, unlock },
        })
        return { lock, unlock }
      }

      afterEach(() => {
        Reflect.deleteProperty(navigator, 'keyboard')
      })

      function goFullscreen(container: HTMLElement) {
        Object.defineProperty(document, 'fullscreenElement', {
          configurable: true,
          value: container.firstElementChild,
        })
        Object.defineProperty(document, 'exitFullscreen', {
          configurable: true,
          value: () => Promise.resolve(),
        })
        act(() => {
          document.dispatchEvent(new Event('fullscreenchange'))
        })
      }

      it('holds Escape for the menu while it is open, and lets go when it closes', () => {
        const { lock, unlock } = keyboard()
        const { container, video } = setup()
        startPlaying(video)
        goFullscreen(container)
        expect(lock).not.toHaveBeenCalled()
        openSettings()
        expect(lock).toHaveBeenCalledWith(['Escape'])
        fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
        expect(unlock).toHaveBeenCalled()
      })

      it('works where the browser has no keyboard lock', () => {
        const { container, video } = setup()
        startPlaying(video)
        goFullscreen(container)
        openSettings()
        expect(screen.getByRole('menu')).toBeTruthy()
      })

      it('works where the lock is refused', async () => {
        const { lock } = keyboard()
        lock.mockImplementation(() => Promise.reject(new Error('refused')))
        const { container, video } = setup()
        startPlaying(video)
        goFullscreen(container)
        openSettings()
        await act(async () => {})
        expect(screen.getByRole('menu')).toBeTruthy()
      })
    })
  })
})

function failWith(video: HTMLVideoElement, code?: number) {
  Object.defineProperty(video, 'error', { configurable: true, value: code ? { code } : null })
  emit(video, 'error')
}

const RETRY_WAITS = [0, 500, 1000, 2000, 4000]

/** The `play()` promises still waiting, which a reload rejects the way a browser does. */
const pendingPlays: Array<(error: unknown) => void> = []
let holdPlay = false
/** The `preload` the element had at each `load()`. */
const loadedWith: string[] = []

/** A `load()` that does what a browser's does: the clip starts over, and what was playing is cut off. */
function reloads() {
  Object.assign(media, { duration: 17 })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    media.paused = false
    media.ended = false
    this.dispatchEvent(new Event('play'))
    return new Promise<void>((resolve, reject) => {
      pendingPlays.push(reject)
      if (!holdPlay) resolve()
    })
  })
  return vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    Object.assign(media, {
      currentTime: 0,
      duration: Number.NaN,
      ended: false,
      networkState: 2,
      paused: true,
      readyState: 0,
    })
    loadedWith.push(this.preload)
    this.playbackRate = this.defaultPlaybackRate
    Reflect.deleteProperty(this, 'error')
    for (const reject of pendingPlays.splice(0)) {
      reject(
        new DOMException('The play() request was interrupted by a new load request.', 'AbortError'),
      )
    }
    this.dispatchEvent(new Event('emptied'))
    this.dispatchEvent(new Event('loadstart'))
  })
}

/** The reload reached the file: the browser knows the length again. */
function metadataArrives(video: HTMLVideoElement) {
  media.duration = 17
  media.readyState = 1
  emit(video, 'loadedmetadata')
}

/** Fails every reload the player tries after a dropped connection, so the tries run out. */
function dropForGood(video: HTMLVideoElement) {
  failWith(video, 2)
  for (const wait of RETRY_WAITS) {
    act(() => {
      vi.advanceTimersByTime(wait)
    })
    failWith(video, 4)
  }
}

describe('error message', () => {
  it('says the video is no longer available when the network failed for good', () => {
    reloads()
    const { video } = setup()
    startPlaying(video)
    dropForGood(video)
    expect(screen.getByRole('alert').textContent).toBe('This video is no longer available.')
  })

  it('says the video cannot be played for any other failure, and for a failed source', () => {
    const { video } = setup({ children: <source src="bad.webm" type="video/webm" /> })
    startPlaying(video)
    failWith(video, 4)
    expect(screen.getByRole('alert').textContent).toBe('This video cannot be played.')
    emit(video, 'loadstart')
    expect(screen.queryByRole('alert')).toBeNull()
    act(() => {
      video.querySelector('source')!.dispatchEvent(new Event('error'))
    })
    expect(screen.getByRole('alert').textContent).toBe('This video cannot be played.')
  })

  it('covers the player and takes the controls, the big button and the menu away', () => {
    const { video } = setup({ qualities: ['720p'] })
    startPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }), { detail: 1 })
    expect(screen.getByRole('menu')).toBeTruthy()
    failWith(video, 4)
    expect(screen.queryByRole('menu')).toBeNull()
    expect(screen.queryByRole('slider')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('alert').closest('[role="group"]')).toBeTruthy()
  })

  it('shows it before the first play too, in place of the big button, without a live role', () => {
    const { container, video } = setup()
    failWith(video, 4)
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(container.querySelector('[data-error]')!.textContent).toBe(
      'This video cannot be played.',
    )
  })

  it('is announced once the clip has started', () => {
    const { container, video } = setup()
    startPlaying(video)
    failWith(video, 4)
    expect(container.querySelector('[data-error]')!.getAttribute('role')).toBe('alert')
  })

  it('clears when the source changes or loads again', () => {
    const { rerender, video } = setup()
    startPlaying(video)
    failWith(video, 4)
    rerender(<VideoPlayer label="Waterfall" src="other.webm" />)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: /Play|Pause/ })).toBeTruthy()
    failWith(video, 4)
    expect(screen.getByRole('alert')).toBeTruthy()
    emit(video, 'loadstart')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('clears when a new source starts loading after every source failed', () => {
    const { container, video } = setup({
      children: <source src="bad.webm" type="video/webm" />,
      src: undefined,
    })
    act(() => {
      video.querySelector('source')!.dispatchEvent(new Event('error'))
    })
    expect(container.querySelector('[data-error]')).toBeTruthy()
    emit(video, 'loadedmetadata')
    expect(container.querySelector('[data-error]')).toBeNull()
  })

  it('shows an error that was there before the listeners were, but not a bare networkState', () => {
    const error = vi.spyOn(HTMLMediaElement.prototype, 'error', 'get')
    error.mockReturnValue({ code: 4 } as MediaError)
    const first = setup()
    expect(first.container.querySelector('[data-error]')).toBeTruthy()
    cleanup()
    error.mockReturnValue(null)
    media.networkState = 3
    const second = setup()
    expect(second.container.querySelector('[data-error]')).toBeNull()
    error.mockRestore()
  })

  it('moves focus onto the message and back to the player without scrolling the page', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')
    const { container, rerender, video } = setup()
    startPlaying(video)
    screen.getByRole('button', { name: 'Pause' }).focus()
    failWith(video, 4)
    const box = container.querySelector<HTMLElement>('[data-error]')!
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true })
    expect(document.activeElement).toBe(box)
    rerender(<VideoPlayer label="Waterfall" src="other.webm" />)
    emit(video, 'loadedmetadata')
    expect(document.activeElement).toBe(container.querySelector('[role="group"]'))
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true })
  })

  it('lets go of a drag and a held bar that the failure interrupted', () => {
    const { container, rerender, video } = setup()
    startPlaying(video)
    fireEvent.pointerDown(screen.getByRole('slider', { name: 'Seek' }))
    failWith(video, 4)
    rerender(<VideoPlayer label="Waterfall" src="other.webm" />)
    media.paused = false
    emit(video, 'playing')
    fireEvent.keyDown(container.querySelector('[role="group"]')!, { key: 'm' })
    act(() => {
      vi.advanceTimersByTime(IDLE_MS)
    })
    expect(container.querySelector('[data-faded]')!.getAttribute('data-faded')).toBe('true')
  })

  it('never comes from a source with a fallback after it', () => {
    const { video } = setup({
      children: (
        <>
          <source src="first.webm" type="video/webm" />
          <source src="second.mp4" type="video/mp4" />
        </>
      ),
      src: undefined,
    })
    startPlaying(video)
    act(() => {
      video.querySelector('source')!.dispatchEvent(new Event('error'))
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('leaves fullscreen usable: F and a double click toggle it, and focus stays in the player', () => {
    const requestFullscreen = vi.fn(() => Promise.resolve())
    HTMLElement.prototype.requestFullscreen = requestFullscreen
    const { container, video } = setup()
    startPlaying(video)
    screen.getByRole('button', { name: 'Pause' }).focus()
    failWith(video, 4)
    const alert = screen.getByRole('alert')
    expect(document.activeElement).toBe(alert)
    fireEvent.keyDown(alert, { key: 'f' })
    expect(requestFullscreen).toHaveBeenCalledTimes(1)
    fireEvent.doubleClick(alert)
    expect(requestFullscreen).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(alert, { key: 'k' })
    fireEvent.keyDown(alert, { key: ' ' })
    expect(media.paused).toBe(true)
    expect(container.querySelector('[role="group"]')).toBeTruthy()
  })

  it('does not take focus when it was elsewhere', () => {
    const { video } = setup()
    startPlaying(video)
    const outside = document.createElement('button')
    document.body.append(outside)
    outside.focus()
    failWith(video, 4)
    expect(document.activeElement).toBe(outside)
    outside.remove()
  })
})

describe('keyboard', () => {
  function press(target: Element, key: string, init: KeyboardEventInit = {}) {
    // `fireEvent` returns false when a handler called preventDefault.
    return !fireEvent.keyDown(target, { key, ...init })
  }

  function playing() {
    const view = setup()
    startPlaying(view.video)
    media.paused = false
    media.currentTime = 8
    const group = view.container.querySelector<HTMLElement>('[role="group"]')!
    return { ...view, group }
  }

  it('plays and pauses with Space or K, and replays a clip that ended', () => {
    const { group } = playing()
    expect(press(group, 'k')).toBe(true)
    expect(media.paused).toBe(true)
    expect(press(group, ' ')).toBe(true)
    expect(media.paused).toBe(false)
    expect(press(group, 'K')).toBe(true)
    expect(media.paused).toBe(true)
    media.ended = true
    press(group, 'k')
    expect(media.currentTime).toBe(0)
    expect(media.paused).toBe(false)
  })

  it('goes fullscreen with F', () => {
    const requestFullscreen = vi.fn(() => Promise.resolve())
    HTMLElement.prototype.requestFullscreen = requestFullscreen
    const { group } = playing()
    expect(press(group, 'f')).toBe(true)
    expect(requestFullscreen).toHaveBeenCalledTimes(1)
  })

  it('seeks 5 seconds with the arrows and 10 with J and L, and stays inside the clip', () => {
    const { group } = playing()
    press(group, 'ArrowRight')
    expect(media.currentTime).toBe(13)
    press(group, 'ArrowLeft')
    expect(media.currentTime).toBe(8)
    press(group, 'l')
    expect(media.currentTime).toBe(17)
    press(group, 'l')
    expect(media.currentTime).toBe(17)
    press(group, 'j')
    expect(media.currentTime).toBe(7)
    press(group, 'j')
    expect(media.currentTime).toBe(0)
    press(group, 'ArrowLeft')
    expect(media.currentTime).toBe(0)
  })

  it('restarts with 0', () => {
    const { group } = playing()
    expect(press(group, '0')).toBe(true)
    expect(media.currentTime).toBe(0)
    expect(media.paused).toBe(false)
  })

  it('reports a move with 0 and with the Seek slider', () => {
    const onMove = vi.fn()
    const { container, video } = setup({ onMove })
    startPlaying(video)
    const group = container.querySelector<HTMLElement>('[role="group"]')!
    press(group, '0')
    expect(onMove).toHaveBeenLastCalledWith(0)
    fireEvent.change(screen.getByRole('slider', { name: 'Seek' }), { target: { value: '12' } })
    expect(onMove).toHaveBeenLastCalledWith(12)
  })

  it('changes the volume by a tenth of the slider, and keeps it between 0 and 1', () => {
    const { group } = playing()
    media.volume = 0.25
    press(group, 'ArrowUp')
    expect(media.volume).toBeCloseTo(0.36, 5)
    press(group, 'ArrowDown')
    press(group, 'ArrowDown')
    expect(media.volume).toBeCloseTo(0.16, 5)
    for (let step = 0; step < 12; step += 1) press(group, 'ArrowUp')
    expect(media.volume).toBe(1)
    for (let step = 0; step < 12; step += 1) press(group, 'ArrowDown')
    expect(media.volume).toBe(0)
    expect(media.muted).toBe(true)
  })

  it('unmutes when the volume goes up on a muted clip', () => {
    const { group } = playing()
    media.muted = true
    emit(group.querySelector('video')!, 'volumechange')
    press(group, 'ArrowUp')
    expect(media.muted).toBe(false)
    expect(media.volume).toBeGreaterThan(0)
  })

  it('mutes and unmutes with M', () => {
    const { group } = playing()
    press(group, 'm')
    expect(media.muted).toBe(true)
    press(group, 'm')
    expect(media.muted).toBe(false)
  })

  it('does nothing for a key with Ctrl, Meta or Alt, or one already handled', () => {
    const { group } = playing()
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      expect(press(group, 'k', init)).toBe(false)
      expect(press(group, 'ArrowRight', init)).toBe(false)
    }
    expect(media.paused).toBe(false)
    expect(media.currentTime).toBe(8)
    const inner = screen.getByRole('button', { name: 'Pause' })
    inner.addEventListener('keydown', (event) => event.preventDefault())
    press(inner, 'm')
    expect(media.muted).toBe(false)
  })

  it('does nothing while a key is being composed', () => {
    const { group } = playing()
    press(group, 'k', { isComposing: true })
    expect(media.paused).toBe(false)
  })

  it('leaves Space and Enter on a button to that button', () => {
    const { group } = playing()
    const mute = screen.getByRole('button', { name: 'Mute' })
    expect(press(mute, ' ')).toBe(false)
    expect(press(mute, 'Enter')).toBe(false)
    expect(media.paused).toBe(false)
    expect(press(group, 'Enter')).toBe(false)
    expect(media.paused).toBe(false)
  })

  it('leaves the arrow keys to the sliders, so they never step twice', () => {
    const { group } = playing()
    const seek = screen.getByRole('slider', { name: 'Seek' })
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      expect(press(seek, key)).toBe(false)
    }
    expect(media.currentTime).toBe(8)
    // The volume slider takes its own key once: one step of a tenth, not two.
    media.volume = 0.25
    press(screen.getByRole('slider', { name: 'Volume' }), 'ArrowUp')
    expect(media.volume).toBeCloseTo(0.36, 5)
    expect(group).toBeTruthy()
  })

  it('leaves every key to the settings menu while it is open', () => {
    playing()
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }), { detail: 1 })
    const menu = screen.getByRole('menu')
    for (const key of ['ArrowRight', 'k', ' ', 'm', 'ArrowUp']) {
      fireEvent.keyDown(menu, { key })
    }
    expect(media.currentTime).toBe(8)
    expect(media.paused).toBe(false)
    expect(media.muted).toBe(false)
  })

  it('repeats a seek or a volume step while a key is held, but not a toggle', () => {
    const { group } = playing()
    press(group, 'ArrowRight', { repeat: true })
    expect(media.currentTime).toBe(13)
    press(group, 'ArrowUp', { repeat: true })
    expect(media.volume).toBeGreaterThan(0.25)
    for (const key of ['k', ' ', 'm', 'f', '0']) {
      expect(press(group, key, { repeat: true })).toBe(true)
    }
    expect(press(group, 'c', { repeat: true })).toBe(false)
    expect(media.paused).toBe(false)
    expect(media.muted).toBe(false)
  })

  it('lets other keys through untouched', () => {
    const { group } = playing()
    for (const key of ['a', 'Tab', 'Escape', 'PageDown', '?']) {
      expect(press(group, key)).toBe(false)
    }
  })

  it('does not stop a seek key before the length is known', () => {
    const { group } = playing()
    media.duration = Number.NaN
    expect(press(group, 'ArrowRight')).toBe(false)
  })

  it('brings the controls back, like any pointer activity', () => {
    const { controls, group } = playing()
    expect(controls.getAttribute('data-faded')).toBe('true')
    press(group, 'm')
    expect(controls.getAttribute('data-faded')).toBe('false')
    act(() => {
      vi.advanceTimersByTime(IDLE_MS)
    })
    expect(controls.getAttribute('data-faded')).toBe('true')
  })

  it('answers only inside the player', () => {
    playing()
    fireEvent.keyDown(document.body, { key: 'k' })
    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(media.paused).toBe(false)
    expect(media.currentTime).toBe(8)
  })

  it('names the shortcuts on the buttons they match', () => {
    playing()
    expect(screen.getByRole('button', { name: 'Pause' }).getAttribute('aria-keyshortcuts')).toBe(
      'K Space',
    )
    expect(screen.getByRole('button', { name: 'Mute' }).getAttribute('aria-keyshortcuts')).toBe('M')
    expect(
      screen.getByRole('button', { name: 'Enter fullscreen' }).getAttribute('aria-keyshortcuts'),
    ).toBe('F')
  })

  it('can take focus without becoming a Tab stop', () => {
    const { group } = playing()
    expect(group.getAttribute('tabindex')).toBe('-1')
  })
})

describe('a dropped connection', () => {
  let load: ReturnType<typeof reloads>

  beforeEach(() => {
    load = reloads()
  })

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'onLine')
    holdPlay = false
    pendingPlays.length = 0
    loadedWith.length = 0
  })

  function advance(ms: number) {
    act(() => {
      vi.advanceTimersByTime(ms)
    })
  }

  /** A clip playing at 9 seconds, in a page that was shown to a viewer. */
  function playingAt9(props: Parameters<typeof setup>[0] = {}) {
    const view = setup(props)
    startPlaying(view.video)
    media.paused = false
    media.currentTime = 9
    const group = view.container.querySelector<HTMLElement>('[role="group"]')!
    return { ...view, group }
  }

  /** The drop, and the first reload that follows it. */
  function dropAndReload(video: HTMLVideoElement) {
    failWith(video, 2)
    advance(0)
  }

  function seekValue() {
    return Number(screen.getByRole<HTMLInputElement>('slider', { name: 'Seek' }).value)
  }

  it('reloads at once and keeps the controls up, with no message and no pause', () => {
    const { container, video } = playingAt9()
    failWith(video, 2)
    expect(container.querySelector('[data-error]')).toBeNull()
    expect(HTMLMediaElement.prototype.pause).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    advance(0)
    expect(load).toHaveBeenCalledTimes(1)
    // The browser has reset the element, and the controls still show the clip as it was.
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    expect(seekValue()).toBe(9)
  })

  it('waits a little longer before each try, and shows the network message after five', () => {
    const { container, video } = playingAt9()
    failWith(video, 2)
    advance(0)
    expect(load).toHaveBeenCalledTimes(1)
    failWith(video, 4)
    advance(499)
    expect(load).toHaveBeenCalledTimes(1)
    advance(1)
    expect(load).toHaveBeenCalledTimes(2)
    failWith(video, 4)
    advance(1000)
    failWith(video, 4)
    advance(2000)
    failWith(video, 4)
    advance(4000)
    expect(load).toHaveBeenCalledTimes(5)
    expect(container.querySelector('[data-error]')).toBeNull()
    failWith(video, 4)
    expect(container.querySelector('[data-error]')!.textContent).toBe(
      'This video is no longer available.',
    )
    advance(60_000)
    expect(load).toHaveBeenCalledTimes(5)
  })

  it('puts the position back and plays on when it was playing', () => {
    const { container, video } = playingAt9()
    dropAndReload(video)
    expect(media.currentTime).toBe(0)
    metadataArrives(video)
    expect(container.querySelector('[data-error]')).toBeNull()
    expect(media.currentTime).toBe(9)
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
    emit(video, 'playing')
    expect(media.paused).toBe(false)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })

  it('leaves a paused clip paused, at the same spot, and lets the controls work again at once', () => {
    const { video } = setup()
    startPlaying(video)
    media.paused = true
    media.currentTime = 4
    dropAndReload(video)
    metadataArrives(video)
    expect(media.currentTime).toBe(4)
    expect(media.paused).toBe(true)
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
    // Recovery is over, so Play now reaches the element.
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
  })

  it('does not call a paused clip back through canplay alone', () => {
    const { video } = setup()
    startPlaying(video)
    media.paused = true
    media.currentTime = 4
    dropAndReload(video)
    emit(video, 'canplay')
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
  })

  it('keeps the sound and the speed it had', () => {
    const { video } = setup({ initialMuted: true })
    startPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }), { detail: 1 })
    fireEvent.click(screen.getByRole('menuitem', { name: /Playback speed/ }))
    fireEvent.click(screen.getByRole('menuitemradio', { name: '1.5x' }))
    media.paused = false
    dropAndReload(video)
    expect(load).toHaveBeenCalledTimes(1)
    metadataArrives(video)
    emit(video, 'playing')
    expect(media.muted).toBe(true)
    expect(media.volume).toBe(0.25)
    expect(video.playbackRate).toBe(1.5)
  })

  describe('the viewer pauses and plays while it reloads', () => {
    it.each([
      [
        'the Pause button',
        (video: HTMLVideoElement, group: HTMLElement) => {
          void video
          fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
          void group
        },
      ],
      [
        'a click on the picture',
        (video: HTMLVideoElement) => {
          fireEvent.click(video, { detail: 1 })
        },
      ],
      [
        'Space',
        (_video: HTMLVideoElement, group: HTMLElement) => {
          fireEvent.keyDown(group, { key: ' ' })
        },
      ],
      [
        'K',
        (_video: HTMLVideoElement, group: HTMLElement) => {
          fireEvent.keyDown(group, { key: 'k' })
        },
      ],
    ])('comes back paused at the same spot after %s', (_name, press) => {
      const { group, video } = playingAt9()
      dropAndReload(video)
      press(video, group)
      expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
      expect(HTMLMediaElement.prototype.pause).not.toHaveBeenCalled()
      metadataArrives(video)
      expect(media.currentTime).toBe(9)
      expect(media.paused).toBe(true)
      expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    })

    it('comes back playing when Play was pressed on a paused clip, even if the next try fails', () => {
      const { video } = setup()
      startPlaying(video)
      media.paused = true
      media.currentTime = 4
      dropAndReload(video)
      fireEvent.click(screen.getByRole('button', { name: 'Play' }))
      expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
      expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
      failWith(video, 4)
      advance(500)
      expect(load).toHaveBeenCalledTimes(2)
      metadataArrives(video)
      expect(media.currentTime).toBe(4)
      expect(media.paused).toBe(false)
    })

    it('plays the clip when Play is pressed before the first play and the connection drops', () => {
      const { video } = setup()
      failWith(video, 2)
      advance(0)
      fireEvent.click(screen.getByRole('button', { name: 'Play' }))
      expect(screen.queryByRole('button', { name: 'Play' })).toBeNull()
      metadataArrives(video)
      expect(media.paused).toBe(false)
    })
  })

  describe('the drop comes between loadedmetadata and playing', () => {
    it('ignores the interrupted play() and keeps the position, the intent and the count', async () => {
      holdPlay = true
      const { video } = playingAt9()
      dropAndReload(video)
      metadataArrives(video)
      expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
      failWith(video, 2)
      advance(500)
      await act(async () => {})
      expect(load).toHaveBeenCalledTimes(2)
      expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
      holdPlay = false
      metadataArrives(video)
      expect(media.currentTime).toBe(9)
      expect(media.paused).toBe(false)
      emit(video, 'playing')
      await act(async () => {})
      expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
      // The count went on from two: three more tries, then the message.
      failWith(video, 2)
      for (const wait of [1000, 2000, 4000]) {
        advance(wait)
        failWith(video, 4)
      }
      expect(load).toHaveBeenCalledTimes(5)
      expect(screen.getByRole('alert')).toBeTruthy()
    })

    it('leaves the clip paused at the right spot when play() is refused', async () => {
      const { video } = playingAt9()
      dropAndReload(video)
      vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() =>
        Promise.reject(new DOMException('Not allowed', 'NotAllowedError')),
      )
      metadataArrives(video)
      await act(async () => {})
      expect(media.currentTime).toBe(9)
      expect(media.paused).toBe(true)
      expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    })
  })

  describe('the viewer seeks while it reloads', () => {
    it('moves the bar with the arrows, J, L and 0, from the last known length', () => {
      const { group, video } = playingAt9()
      dropAndReload(video)
      expect(Number.isNaN(media.duration)).toBe(true)
      expect(!fireEvent.keyDown(group, { key: 'ArrowRight' })).toBe(true)
      expect(seekValue()).toBe(14)
      fireEvent.keyDown(group, { key: 'l' })
      expect(seekValue()).toBe(17)
      fireEvent.keyDown(group, { key: 'ArrowLeft' })
      expect(seekValue()).toBe(12)
      fireEvent.keyDown(group, { key: 'j' })
      expect(seekValue()).toBe(2)
      fireEvent.keyDown(group, { key: '0' })
      expect(seekValue()).toBe(0)
      fireEvent.keyDown(group, { key: 'l' })
      metadataArrives(video)
      expect(media.currentTime).toBe(10)
    })

    it('moves the bar when it is dragged, and puts the clip there', () => {
      const { video } = playingAt9()
      dropAndReload(video)
      fireEvent.change(screen.getByRole('slider', { name: 'Seek' }), { target: { value: '3' } })
      expect(seekValue()).toBe(3)
      metadataArrives(video)
      expect(media.currentTime).toBe(3)
    })

    it('does not let the frame loop of a short clip pull the bar back to the start', () => {
      const { group, video } = playingAt9()
      dropAndReload(video)
      fireEvent.keyDown(group, { key: 'ArrowRight' })
      advance(500)
      expect(seekValue()).toBe(14)
    })
  })

  it('keeps showing the real sound while it reloads, and M toggles every time', async () => {
    const { group, video } = playingAt9()
    dropAndReload(video)
    fireEvent.keyDown(group, { key: 'm' })
    await act(async () => {})
    expect(media.muted).toBe(true)
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeTruthy()
    fireEvent.keyDown(group, { key: 'm' })
    await act(async () => {})
    expect(media.muted).toBe(false)
    expect(screen.getByRole('button', { name: 'Mute' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }))
    await act(async () => {})
    expect(media.muted).toBe(true)
  })

  describe('the count of tries', () => {
    it('starts over once the clip gets past where it dropped', () => {
      const { video } = playingAt9()
      dropForGood(video)
      cleanup()
      load.mockClear()
      const second = setup()
      startPlaying(second.video)
      media.paused = false
      media.currentTime = 9
      dropAndReload(second.video)
      metadataArrives(second.video)
      emit(second.video, 'playing')
      media.currentTime = 12
      emit(second.video, 'timeupdate')
      dropForGood(second.video)
      expect(screen.getByRole('alert')).toBeTruthy()
      expect(load).toHaveBeenCalledTimes(6)
    })

    it('does not start over for a file that always drops at the same place', () => {
      const { container, video } = playingAt9()
      failWith(video, 2)
      let last = 0
      for (const wait of RETRY_WAITS) {
        advance(wait)
        metadataArrives(video)
        media.paused = false
        emit(video, 'playing')
        emit(video, 'timeupdate')
        failWith(video, 2)
        last = wait
      }
      expect(last).toBe(4000)
      expect(load).toHaveBeenCalledTimes(5)
      expect(container.querySelector('[data-error]')!.textContent).toBe(
        'This video is no longer available.',
      )
    })
  })

  it('waits for the browser to be online without spending a try', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    const { video } = playingAt9()
    failWith(video, 2)
    advance(60_000)
    expect(load).not.toHaveBeenCalled()
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    advance(0)
    expect(load).toHaveBeenCalledTimes(1)
    failWith(video, 4)
    advance(500)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('counts a failure of another kind, such as Safari after a failed load, as a try', () => {
    const { container, video } = playingAt9()
    dropAndReload(video)
    failWith(video, 4)
    expect(container.querySelector('[data-error]')).toBeNull()
    advance(500)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('shows the message at once for a first failure of another kind', () => {
    const { container, video } = playingAt9()
    failWith(video, 3)
    expect(container.querySelector('[data-error]')).toBeTruthy()
    advance(60_000)
    expect(load).not.toHaveBeenCalled()
  })

  it('stops for a new source, an owner load and unmount', () => {
    const first = playingAt9()
    failWith(first.video, 2)
    first.rerender(<VideoPlayer label="Waterfall" src="other.webm" />)
    advance(0)
    expect(load).not.toHaveBeenCalled()
    cleanup()

    const second = playingAt9()
    failWith(second.video, 2)
    emit(second.video, 'loadstart')
    advance(5000)
    expect(load).not.toHaveBeenCalled()
    cleanup()

    const third = playingAt9()
    failWith(third.video, 2)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    third.unmount()
    expect(vi.getTimerCount()).toBe(0)
    advance(5000)
    expect(load).not.toHaveBeenCalled()
  })

  it('syncs the controls to the element when the owner loads another clip mid-recovery', () => {
    const { video } = playingAt9()
    dropAndReload(video)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    act(() => {
      video.load()
    })
    expect(media.paused).toBe(true)
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    advance(5000)
    expect(load).toHaveBeenCalledTimes(2)
  })

  describe('after the metadata is back and before playing starts', () => {
    it('moves the element when the viewer seeks, so the restore does not lose it', () => {
      holdPlay = true
      const { group, video } = playingAt9()
      dropAndReload(video)
      metadataArrives(video)
      expect(media.currentTime).toBe(9)
      fireEvent.keyDown(group, { key: 'ArrowRight' })
      expect(media.currentTime).toBe(14)
      emit(video, 'playing')
      expect(media.currentTime).toBe(14)
      expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    })

    it('stays paused when the owner pauses the clip, and settles', () => {
      holdPlay = true
      const { video } = playingAt9()
      dropAndReload(video)
      metadataArrives(video)
      act(() => {
        video.pause()
      })
      expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Play' }))
      // Recovery is over, so Play now reaches the element.
      expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(3)
    })
  })

  it('goes on playing when the browser pauses the clip as it fails', () => {
    const { video } = playingAt9()
    failWith(video, 2)
    act(() => {
      video.pause()
    })
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    advance(0)
    metadataArrives(video)
    expect(media.paused).toBe(false)
  })

  it('does not fire a pause of its own when it reloads', () => {
    const { video } = playingAt9()
    const paused = vi.fn()
    video.addEventListener('pause', paused)
    dropAndReload(video)
    expect(paused).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })

  it('keeps a seek that the browser had not confirmed when the connection dropped', async () => {
    const { video } = setup()
    startPlaying(video)
    media.paused = true
    media.currentTime = 4
    fireEvent.change(screen.getByRole('slider', { name: 'Seek' }), { target: { value: '14' } })
    // The drop undoes the seek, as WebKit does.
    media.currentTime = 4
    failWith(video, 2)
    advance(0)
    metadataArrives(video)
    expect(media.currentTime).toBe(14)
    await act(async () => {})
  })

  it('keeps the saved time of a paused clip when the connection drops again during the restoring seek', async () => {
    const { video } = setup()
    startPlaying(video)
    media.paused = true
    media.currentTime = 9
    failWith(video, 2)
    advance(0)
    metadataArrives(video)
    expect(media.currentTime).toBe(9)
    // The restoring seek has not finished: the drop puts the clip back at the start.
    media.currentTime = 0
    failWith(video, 2)
    advance(0)
    metadataArrives(video)
    expect(media.currentTime).toBe(9)
    await act(async () => {})
  })

  it('does not write the same time again while the seek to it is still running', async () => {
    const { container, video } = setup()
    const group = container.querySelector<HTMLElement>('[role="group"]')!
    startPlaying(video)
    media.paused = true
    media.currentTime = 3
    vi.spyOn(HTMLMediaElement.prototype, 'seeking', 'get').mockReturnValue(true)
    const write = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')!
      .set as ReturnType<typeof vi.fn>
    write.mockClear()
    fireEvent.keyDown(group, { key: '0' })
    fireEvent.keyDown(group, { key: '0' })
    expect(write).toHaveBeenCalledTimes(1)
    await act(async () => {})
    // Once the seek finished, the same key moves the clip again.
    vi.spyOn(HTMLMediaElement.prototype, 'seeking', 'get').mockReturnValue(false)
    media.currentTime = 3
    fireEvent.keyDown(group, { key: '0' })
    expect(write).toHaveBeenCalledTimes(2)
    await act(async () => {})
  })

  it('goes on from where the clip is once the browser confirmed a seek', async () => {
    const { video } = setup()
    startPlaying(video)
    media.paused = true
    media.currentTime = 4
    fireEvent.change(screen.getByRole('slider', { name: 'Seek' }), { target: { value: '14' } })
    await act(async () => {})
    media.currentTime = 6
    failWith(video, 2)
    advance(0)
    metadataArrives(video)
    expect(media.currentTime).toBe(6)
  })

  describe('a seek to the end', () => {
    it('leaves the clip paused at the end, and Play from there starts over', () => {
      const { group, video } = playingAt9()
      dropAndReload(video)
      fireEvent.keyDown(group, { key: 'l' })
      expect(seekValue()).toBe(17)
      expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Play' }))
      expect(seekValue()).toBe(0)
      expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
      metadataArrives(video)
      expect(media.currentTime).toBe(0)
      expect(media.paused).toBe(false)
    })

    it('reports Play from there, while it reloads, as a move to the start', () => {
      const onMove = vi.fn()
      const { group, video } = playingAt9({ onMove })
      dropAndReload(video)
      fireEvent.keyDown(group, { key: 'l' })
      fireEvent.click(screen.getByRole('button', { name: 'Play' }))
      expect(onMove).toHaveBeenLastCalledWith(0)
    })

    it('comes back paused at the end', () => {
      const { group, video } = playingAt9()
      dropAndReload(video)
      fireEvent.keyDown(group, { key: 'l' })
      metadataArrives(video)
      expect(media.currentTime).toBe(17)
      expect(media.paused).toBe(true)
      expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
    })

    it('keeps a looping clip playing', () => {
      const view = setup({ loop: true })
      startPlaying(view.video)
      media.paused = false
      media.currentTime = 9
      const group = view.container.querySelector<HTMLElement>('[role="group"]')!
      dropAndReload(view.video)
      fireEvent.keyDown(group, { key: 'l' })
      expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    })
  })

  it('fetches the length again for a clip that waits for a play, and gives the setting back', () => {
    const { video } = setup({ preload: 'none' })
    startPlaying(video)
    media.paused = true
    media.currentTime = 4
    dropAndReload(video)
    expect(loadedWith).toEqual(['metadata'])
    metadataArrives(video)
    expect(video.preload).toBe('none')
  })

  describe('the page is hidden', () => {
    function tree(mode: 'visible' | 'hidden') {
      return (
        <Activity mode={mode}>
          <VideoPlayer label="Waterfall" src="clip.webm" />
        </Activity>
      )
    }

    function shown() {
      const view = render(tree('visible'))
      const video = view.container.querySelector('video')!
      startPlaying(video)
      media.paused = false
      media.currentTime = 9
      return { ...view, video }
    }

    it('pauses while it is hidden and carries on when it shows again, paused at the same spot', () => {
      const view = shown()
      failWith(view.video, 2)
      view.rerender(tree('hidden'))
      advance(5000)
      expect(load).not.toHaveBeenCalled()
      view.rerender(tree('visible'))
      advance(0)
      expect(load).toHaveBeenCalledTimes(1)
      metadataArrives(view.video)
      expect(media.currentTime).toBe(9)
      expect(media.paused).toBe(true)
      expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    })

    it('finds the clip back when the hidden load finished, and is not stuck in recovery', () => {
      const view = shown()
      dropAndReload(view.video)
      view.rerender(tree('hidden'))
      media.duration = 17
      vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(1)
      view.rerender(tree('visible'))
      expect(media.currentTime).toBe(9)
      expect(media.paused).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'Play' }))
      expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
    })

    it('tries again when the hidden load failed on its source, which leaves no error', () => {
      const view = shown()
      dropAndReload(view.video)
      view.rerender(tree('hidden'))
      media.networkState = 3
      view.rerender(tree('visible'))
      advance(500)
      expect(load).toHaveBeenCalledTimes(2)
    })

    it('shows the message of a source that changed and failed while hidden', () => {
      const view = shown()
      view.rerender(tree('hidden'))
      view.rerender(
        <Activity mode="hidden">
          <VideoPlayer label="Waterfall" src="other.webm" />
        </Activity>,
      )
      failWith(view.video, 4)
      view.rerender(
        <Activity mode="visible">
          <VideoPlayer label="Waterfall" src="other.webm" />
        </Activity>,
      )
      expect(screen.getByRole('alert').textContent).toBe('This video cannot be played.')
    })

    it('tries again when the hidden load failed', () => {
      const view = shown()
      dropAndReload(view.video)
      view.rerender(tree('hidden'))
      Object.defineProperty(view.video, 'error', { configurable: true, value: { code: 2 } })
      view.rerender(tree('visible'))
      advance(500)
      expect(load).toHaveBeenCalledTimes(2)
    })

    it('still listens for the connection after the message', () => {
      const view = shown()
      dropForGood(view.video)
      view.rerender(tree('hidden'))
      view.rerender(tree('visible'))
      act(() => {
        window.dispatchEvent(new Event('online'))
      })
      expect(load).toHaveBeenCalledTimes(6)
    })
  })

  describe('after the message', () => {
    it('tries once more when the connection comes back, and the clip returns', () => {
      const { container, video } = playingAt9()
      dropForGood(video)
      const box = container.querySelector('[data-error]')!
      expect(box).toBeTruthy()
      expect(load).toHaveBeenCalledTimes(5)
      act(() => {
        window.dispatchEvent(new Event('online'))
      })
      expect(load).toHaveBeenCalledTimes(6)
      expect(container.querySelector('[data-error]')).toBe(box)
      metadataArrives(video)
      expect(container.querySelector('[data-error]')).toBeNull()
      expect(media.currentTime).toBe(9)
    })

    it('shows the message again when that try fails, and tries again on the next online', () => {
      const { container, video } = playingAt9()
      dropForGood(video)
      act(() => {
        window.dispatchEvent(new Event('online'))
      })
      expect(load).toHaveBeenCalledTimes(6)
      failWith(video, 4)
      expect(container.querySelector('[data-error]')!.textContent).toBe(
        'This video is no longer available.',
      )
      act(() => {
        window.dispatchEvent(new Event('online'))
      })
      expect(load).toHaveBeenCalledTimes(7)
    })

    it('leaves the controls at rest, so they fade once the clip plays again', () => {
      // The reader uses a mouse, so focus that returns to the box shows no ring and wakes nothing.
      // happy-dom matches `:focus-visible` on any focus.
      const matches = Element.prototype.matches
      vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, query) {
        return query !== ':focus-visible' && matches.call(this, query)
      })
      const { container, group, video } = playingAt9()
      failWith(video, 2)
      for (const wait of RETRY_WAITS) {
        advance(wait)
        if (wait === 4000) fireEvent.pointerMove(group, { pointerType: 'mouse' })
        failWith(video, 4)
      }
      expect(container.querySelector('[data-error]')).toBeTruthy()
      act(() => {
        window.dispatchEvent(new Event('online'))
      })
      metadataArrives(video)
      emit(video, 'playing')
      expect(container.querySelector('[data-faded]')!.getAttribute('data-faded')).toBe('true')
    })

    it('does not take focus when the message did not have it, after a source change or a hide', () => {
      const view = render(
        <Activity mode="visible">
          <VideoPlayer label="Waterfall" src="clip.webm" />
        </Activity>,
      )
      const video = view.container.querySelector('video')!
      startPlaying(video)
      const outside = document.createElement('button')
      document.body.append(outside)
      outside.focus()
      failWith(video, 4)
      view.rerender(
        <Activity mode="hidden">
          <VideoPlayer label="Waterfall" src="clip.webm" />
        </Activity>,
      )
      view.rerender(
        <Activity mode="visible">
          <VideoPlayer label="Waterfall" src="other.webm" />
        </Activity>,
      )
      expect(document.activeElement).toBe(outside)
      outside.remove()
    })

    it('does not take focus when the message had it before a hide, and the source changes after', () => {
      const tree = (mode: 'visible' | 'hidden', src: string) => (
        <Activity mode={mode}>
          <VideoPlayer label="Waterfall" src={src} />
        </Activity>
      )
      const view = render(tree('visible', 'clip.webm'))
      const video = view.container.querySelector('video')!
      startPlaying(video)
      screen.getByRole('button', { name: 'Pause' }).focus()
      failWith(video, 4)
      expect(document.activeElement).toBe(screen.getByRole('alert'))
      view.rerender(tree('hidden', 'clip.webm'))
      view.rerender(tree('visible', 'clip.webm'))
      ;(document.activeElement as HTMLElement | null)?.blur()
      view.rerender(tree('visible', 'other.webm'))
      expect(document.activeElement).toBe(document.body)
    })
  })

  it('does not report an error when Safari refuses fullscreen before the length is known', () => {
    const { video } = setup()
    startPlaying(video)
    Object.assign(video, {
      webkitEnterFullscreen: () => {
        throw new DOMException('No metadata', 'InvalidStateError')
      },
    })
    const errors: unknown[] = []
    const record = (event: ErrorEvent) => errors.push(event.error)
    window.addEventListener('error', record)
    fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }))
    window.removeEventListener('error', record)
    expect(errors).toEqual([])
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('keys before the first play, and with Shift', () => {
  function press(target: Element, key: string, init: KeyboardEventInit = {}) {
    return !fireEvent.keyDown(target, { key, ...init })
  }

  it('takes only Space, K and F before the clip has started', () => {
    const requestFullscreen = vi.fn(() => Promise.resolve())
    HTMLElement.prototype.requestFullscreen = requestFullscreen
    const { container } = setup()
    const group = container.querySelector<HTMLElement>('[role="group"]')!
    for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'j', 'l', '0', 'm', 'c']) {
      expect(press(group, key)).toBe(false)
    }
    expect(press(group, 'f')).toBe(true)
    expect(requestFullscreen).toHaveBeenCalledTimes(1)
    expect(press(group, 'k')).toBe(true)
    expect(media.paused).toBe(false)
  })

  it('leaves Space and the arrows to the page with Shift, but not other keys', () => {
    const { container, video } = setup()
    startPlaying(video)
    media.paused = false
    const group = container.querySelector<HTMLElement>('[role="group"]')!
    expect(press(group, ' ', { shiftKey: true })).toBe(false)
    expect(press(group, 'ArrowRight', { shiftKey: true })).toBe(false)
    expect(media.paused).toBe(false)
    expect(press(group, 'K', { shiftKey: true })).toBe(true)
    expect(media.paused).toBe(true)
  })
})

describe('loading spinner', () => {
  const FRAME_MS = 16

  function frame() {
    act(() => {
      vi.advanceTimersByTime(FRAME_MS)
    })
  }

  function spinner(container: HTMLElement) {
    return container.querySelector('[data-loading]')
  }

  /** The viewer asks for play on a clip that has nothing to show yet. */
  function askForPlay(video: HTMLVideoElement) {
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    return video
  }

  it('is not there before anyone asks for play', () => {
    const { container, video } = setup()
    emit(video, 'waiting')
    emit(video, 'stalled')
    frame()
    expect(spinner(container)).toBeNull()
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('shows one frame after play when the clip cannot play yet', () => {
    const { container, video } = setup()
    askForPlay(video)
    expect(spinner(container)).toBeNull()
    frame()
    expect(spinner(container)).toBeTruthy()
  })

  it('has a hidden svg with a track and a half-circle arc, and takes no clicks', () => {
    const { container, video } = setup()
    askForPlay(video)
    frame()
    const svg = spinner(container)!.querySelector('svg')!
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(svg.getAttribute('viewBox')).toBe('0 0 120 120')
    const [track, arc] = svg.querySelectorAll('circle')
    expect(track?.getAttribute('stroke-width')).toBe('8')
    expect(track?.getAttribute('stroke-opacity')).toBe('0.25')
    expect(arc?.getAttribute('stroke-width')).toBe('10')
    expect(arc?.getAttribute('stroke-opacity')).toBe('0.75')
    expect(arc?.getAttribute('pathLength')).toBe('100')
    expect(arc?.getAttribute('stroke-dasharray')).toBe('100')
    expect(arc?.getAttribute('stroke-dashoffset')).toBe('50')
    expect(container.querySelector('[role="status"], [aria-live]')).toBeNull()
  })

  it('does not show when the clip can already play', () => {
    const { container, video } = setup()
    media.readyState = 4
    askForPlay(video)
    frame()
    expect(spinner(container)).toBeNull()
  })

  it('does not show when playing comes inside that frame', () => {
    const { container, video } = setup()
    askForPlay(video)
    media.readyState = 4
    emit(video, 'playing')
    frame()
    expect(spinner(container)).toBeNull()
  })

  it('does not show when the clip can play again inside that frame, even if no event came', () => {
    const { container, video } = setup()
    askForPlay(video)
    media.readyState = 3
    frame()
    expect(spinner(container)).toBeNull()
  })

  it('shows on waiting while playing, and on a stall with nothing to show', () => {
    const { container, video } = setup()
    startPlaying(video)
    media.paused = false
    media.readyState = 2
    emit(video, 'waiting')
    frame()
    expect(spinner(container)).toBeTruthy()
    emit(video, 'canplay')
    expect(spinner(container)).toBeNull()
    emit(video, 'stalled')
    frame()
    expect(spinner(container)).toBeTruthy()
  })

  it('does not show for a stall with data to play', () => {
    const { container, video } = setup()
    startPlaying(video)
    media.paused = false
    media.readyState = 4
    emit(video, 'stalled')
    frame()
    expect(spinner(container)).toBeNull()
  })

  it.each(['canplay', 'playing', 'pause', 'ended', 'error'])('goes away on %s', (type) => {
    const { container, video } = setup()
    askForPlay(video)
    frame()
    expect(spinner(container)).toBeTruthy()
    if (type === 'pause') media.paused = true
    if (type === 'ended') media.ended = true
    if (type === 'error') {
      Object.defineProperty(video, 'error', { configurable: true, value: { code: 3 } })
    }
    emit(video, type)
    expect(spinner(container)).toBeNull()
  })

  it('stays off while the clip is paused', () => {
    const { container, video } = setup()
    startPlaying(video)
    media.paused = true
    media.readyState = 1
    emit(video, 'waiting')
    emit(video, 'stalled')
    frame()
    expect(spinner(container)).toBeNull()
  })

  it('goes away when a pause comes inside the frame', () => {
    const { container, video } = setup()
    askForPlay(video)
    media.paused = true
    emit(video, 'pause')
    frame()
    expect(spinner(container)).toBeNull()
  })

  it('never shows with the error message', () => {
    const { container, video } = setup()
    askForPlay(video)
    frame()
    expect(spinner(container)).toBeTruthy()
    failWith(video, 4)
    expect(container.querySelector('[data-error]')).toBeTruthy()
    expect(spinner(container)).toBeNull()
    emit(video, 'waiting')
    frame()
    expect(spinner(container)).toBeNull()
  })

  it('cancels the pending frame on unmount', () => {
    const request = vi.spyOn(globalThis, 'requestAnimationFrame')
    const cancel = vi.spyOn(globalThis, 'cancelAnimationFrame')
    const { container, unmount, video } = setup()
    // A pause that sends no event, so only the cleanup can cancel.
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    askForPlay(video)
    const pending = request.mock.results.map((result) => result.value as number)
    cancel.mockClear()
    unmount()
    const cancelled = cancel.mock.calls.map(([id]) => id)
    for (const id of pending) expect(cancelled).toContain(id)
    expect(() => frame()).not.toThrow()
    expect(container.querySelector('[data-loading]')).toBeNull()
  })

  it('replaces the pending frame when events repeat', () => {
    const request = vi.spyOn(globalThis, 'requestAnimationFrame')
    const cancel = vi.spyOn(globalThis, 'cancelAnimationFrame')
    const { container, video } = setup()
    askForPlay(video)
    const first = request.mock.results.length
    const before = new Set(request.mock.results.map((result) => result.value as number))
    cancel.mockClear()
    emit(video, 'waiting')
    const second = request.mock.results.slice(first).map((result) => result.value as number)
    expect(second).toHaveLength(1)
    expect(cancel.mock.calls).toHaveLength(1)
    expect(before.has(cancel.mock.calls[0]![0] as number)).toBe(true)
    cancel.mockClear()
    emit(video, 'stalled')
    expect(cancel.mock.calls.map(([id]) => id)).toEqual(second)
    frame()
    expect(container.querySelectorAll('[data-loading]')).toHaveLength(1)
  })

  it('goes when a new source empties the element and no pause event comes', () => {
    const { container, rerender, video } = setup()
    askForPlay(video)
    frame()
    expect(spinner(container)).toBeTruthy()
    media.paused = true
    rerender(<VideoPlayer label="Waterfall" src="other.webm" />)
    emit(video, 'emptied')
    expect(spinner(container)).toBeNull()
    frame()
    expect(spinner(container)).toBeNull()
    // Play on a clip that can play must not bring back a stall the emptied element left behind.
    media.readyState = 4
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    frame()
    expect(spinner(container)).toBeNull()
  })

  it('stays while a first source fails and a fallback is left, and goes with the last one', () => {
    const { container } = render(
      <VideoPlayer label="Waterfall">
        <source src="a.webm" type="video/webm" />
        <source src="b.mp4" type="video/mp4" />
      </VideoPlayer>,
    )
    const [first, last] = container.querySelectorAll('source')
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    frame()
    expect(spinner(container)).toBeTruthy()
    act(() => {
      first!.dispatchEvent(new Event('error'))
    })
    expect(spinner(container)).toBeTruthy()
    expect(container.querySelector('[data-error]')).toBeNull()
    act(() => {
      last!.dispatchEvent(new Event('error'))
    })
    expect(container.querySelector('[data-error]')).toBeTruthy()
    expect(spinner(container)).toBeNull()
  })

  describe('while a dropped connection reloads', () => {
    beforeEach(() => {
      reloads()
    })

    afterEach(() => {
      Reflect.deleteProperty(navigator, 'onLine')
      holdPlay = false
      pendingPlays.length = 0
      loadedWith.length = 0
    })

    it('shows for a clip that was playing, through the wait and the reload, and goes when it plays', () => {
      const { container, video } = setup()
      startPlaying(video)
      media.paused = false
      media.readyState = 4
      media.currentTime = 9
      failWith(video, 2)
      expect(spinner(container)).toBeTruthy()
      act(() => {
        vi.advanceTimersByTime(0)
      })
      expect(spinner(container)).toBeTruthy()
      metadataArrives(video)
      expect(spinner(container)).toBeTruthy()
      media.readyState = 4
      emit(video, 'playing')
      expect(spinner(container)).toBeNull()
    })

    it('does not show for a clip that was paused', () => {
      const { container, video } = setup()
      startPlaying(video)
      media.paused = true
      media.currentTime = 4
      failWith(video, 2)
      act(() => {
        vi.advanceTimersByTime(0)
      })
      frame()
      expect(spinner(container)).toBeNull()
    })

    it('goes when the viewer pauses while it reloads', () => {
      const { container, video } = setup()
      startPlaying(video)
      media.paused = false
      failWith(video, 2)
      expect(spinner(container)).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
      expect(spinner(container)).toBeNull()
    })

    it('goes when the viewer pauses after the reload reached its metadata, and stays off a frame later', () => {
      const { container, video } = setup()
      startPlaying(video)
      media.paused = false
      failWith(video, 2)
      act(() => {
        vi.advanceTimersByTime(0)
      })
      metadataArrives(video)
      frame()
      expect(spinner(container)).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
      expect(spinner(container)).toBeNull()
      frame()
      expect(spinner(container)).toBeNull()
    })

    it('goes on a pause in the offline wait, after a pause, a play and a frame', () => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
      const { container, video } = setup()
      startPlaying(video)
      media.paused = false
      failWith(video, 2)
      expect(spinner(container)).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
      fireEvent.click(screen.getByRole('button', { name: 'Play' }))
      frame()
      expect(spinner(container)).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
      expect(spinner(container)).toBeNull()
    })

    it('goes when the source is removed during a retry wait', () => {
      const { container, rerender, video } = setup()
      startPlaying(video)
      media.paused = false
      failWith(video, 2)
      expect(spinner(container)).toBeTruthy()
      rerender(<VideoPlayer label="Waterfall" src={undefined} />)
      expect(spinner(container)).toBeNull()
    })

    it('gives way to the message when the tries run out', () => {
      const { container, video } = setup()
      startPlaying(video)
      media.paused = false
      for (const wait of [0, 500, 1000, 2000, 4000]) {
        failWith(video, 2)
        act(() => {
          vi.advanceTimersByTime(wait)
        })
      }
      failWith(video, 2)
      expect(container.querySelector('[data-error]')).toBeTruthy()
      expect(spinner(container)).toBeNull()
    })
  })
})

describe('focus after a click on the big button', () => {
  const player = () => screen.getByRole('group', { name: 'Waterfall' })

  /** A click that leaves focus on the box, as a browser that doesn't focus buttons does. */
  function clickBigPlay() {
    player().focus()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
  }

  /** `play()` that settles as told, and leaves the element paused unless told otherwise. */
  function nextPlay(result: Promise<void>) {
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementationOnce(() => result)
  }

  /** The clip starts with no click, once focus has left the player. */
  function startByItself(video: HTMLVideoElement) {
    act(() => {
      ;(document.activeElement as HTMLElement | null)?.blur()
    })
    media.paused = false
    emit(video, 'play')
  }

  it.each(['NotAllowedError', 'AbortError'])(
    'takes no focus at a later start after play() rejects with %s',
    async (name) => {
      const { video } = setup()
      nextPlay(Promise.reject(new DOMException('no', name)))
      clickBigPlay()
      await act(async () => {})
      startByItself(video)
      expect(document.activeElement).toBe(document.body)
    },
  )

  it('keeps the click when an AbortError leaves a newer start under way', async () => {
    const { video } = setup()
    nextPlay(Promise.reject(new DOMException('interrupted', 'AbortError')))
    clickBigPlay()
    media.paused = false
    await act(async () => {})
    ;(document.activeElement as HTMLElement | null)?.blur()
    emit(video, 'play')
    expect(document.activeElement).toBe(player())
  })

  it('takes no focus at a later start after a pause before the start', () => {
    const { video } = setup()
    nextPlay(new Promise(() => {}))
    clickBigPlay()
    emit(video, 'pause')
    startByItself(video)
    expect(document.activeElement).toBe(document.body)
  })

  it('takes no focus at a later start after the message covered the player', () => {
    nextPlay(new Promise(() => {}))
    const view = render(<VideoPlayer label="Waterfall" src="clip.webm" />)
    clickBigPlay()
    view.rerender(<VideoPlayer label="Waterfall" src="clip.webm" unavailable />)
    view.rerender(<VideoPlayer label="Waterfall" src="clip.webm" />)
    startByItself(view.container.querySelector('video')!)
    expect(document.activeElement).toBe(document.body)
  })

  it('takes no focus at a later start after the page was hidden', async () => {
    nextPlay(new Promise(() => {}))
    const page = (mode: 'hidden' | 'visible') => (
      <Activity mode={mode}>
        <VideoPlayer label="Waterfall" src="clip.webm" />
      </Activity>
    )
    const view = render(page('visible'))
    await act(async () => {})
    clickBigPlay()
    view.rerender(page('hidden'))
    view.rerender(page('visible'))
    await act(async () => {})
    startByItself(view.container.querySelector('video')!)
    expect(document.activeElement).toBe(document.body)
  })
})

describe('before the controls have loaded', () => {
  async function fresh() {
    vi.resetModules()
    return import('@/components/design/media/video-player')
  }
  const video = (view: ReturnType<typeof render>) => view.container.querySelector('video')!

  it('has a Play button that plays, and hands its focus to the one that replaces it', async () => {
    const player = await fresh()
    const view = render(<player.VideoPlayer label="Waterfall" src="clip.webm" />)
    const button = view.getByRole('button', { name: 'Play' })
    button.focus()
    fireEvent.click(button)
    expect(media.paused).toBe(false)
    await act(async () => {
      await player.loadVideoControls()
    })
    expect(document.activeElement).toBe(view.getByRole('button', { name: 'Pause' }))
  })

  it('leaves focus on the page after a click that did not focus the button', async () => {
    const player = await fresh()
    const view = render(<player.VideoPlayer label="Waterfall" src="clip.webm" />)
    fireEvent.click(view.getByRole('button', { name: 'Play' }))
    await act(async () => {
      await player.loadVideoControls()
    })
    expect(document.activeElement).toBe(document.body)
  })

  it('leaves focus where the reader moved it', async () => {
    const player = await fresh()
    const view = render(
      <>
        <player.VideoPlayer label="Waterfall" src="clip.webm" />
        <button type="button">Elsewhere</button>
      </>,
    )
    const button = view.getByRole('button', { name: 'Play' })
    button.focus()
    fireEvent.click(button)
    const elsewhere = view.getByRole('button', { name: 'Elsewhere' })
    elsewhere.focus()
    await act(async () => {
      await player.loadVideoControls()
    })
    expect(document.activeElement).toBe(elsewhere)
  })

  it('plays and pauses from a click on the picture', async () => {
    vi.doMock('@/components/design/media/video-chrome', () => new Promise(() => {}))
    const player = await fresh()
    const view = render(<player.VideoPlayer label="Waterfall" src="clip.webm" />)
    fireEvent.click(video(view))
    expect(media.paused).toBe(false)
    fireEvent.click(video(view))
    expect(media.paused).toBe(true)
    vi.doUnmock('@/components/design/media/video-chrome')
  })

  it('starts at a quarter volume, and keeps what the reader sets before the controls load', async () => {
    const player = await fresh()
    render(<player.VideoPlayer label="Waterfall" src="clip.webm" />)
    expect(media.volume).toBe(0.25)
    media.volume = 0.8
    media.muted = true
    await act(async () => {
      await player.loadVideoControls()
    })
    expect(media.volume).toBe(0.8)
    expect(media.muted).toBe(true)
  })

  it('has no Play button over a playing clip', async () => {
    vi.doMock('@/components/design/media/video-chrome', () => new Promise(() => {}))
    const player = await fresh()
    const view = render(<player.VideoPlayer label="Waterfall" src="clip.webm" />)
    startPlaying(video(view))
    expect(view.queryByRole('button', { name: 'Play' })).toBeNull()
    vi.doUnmock('@/components/design/media/video-chrome')
  })

  it('leaves the browser controls when they cannot be fetched', async () => {
    vi.doMock('@/components/design/media/video-chrome', () => {
      throw new Error('offline')
    })
    const player = await fresh()
    const view = render(<player.VideoPlayer label="Waterfall" src="clip.webm" />)
    await vi.waitFor(() => expect(video(view).controls).toBe(true))
    expect(view.queryByRole('button', { name: 'Play' })).toBeNull()
    vi.doUnmock('@/components/design/media/video-chrome')
  })
})
