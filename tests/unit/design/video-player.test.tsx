// @vitest-environment happy-dom

import { Activity, createRef } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  IDLE_MS,
  soundFromVolume,
  statusOf,
  toggleSound,
  VideoPlayer,
} from '@/components/design/video-player'

const media = {
  currentTime: 0,
  duration: 17,
  ended: false,
  muted: false,
  networkState: 1,
  paused: true,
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
    const onVolumeChange = vi.fn()
    const { video } = setup({ initialVolume: 0.6, onVolumeChange })
    expect(media.volume).toBe(0.6)
    startPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }))
    expect(media.muted).toBe(true)
    await act(async () => {})
    expect(onVolumeChange).toHaveBeenLastCalledWith({ muted: true, volume: 0.6 })
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }))
    expect(media.muted).toBe(false)
    fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '0' } })
    expect(media.muted).toBe(true)
    expect(media.volume).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }))
    expect(media.muted).toBe(false)
    expect(media.volume).toBe(0.25)
  })

  it('starts muted when asked, without telling its owner', async () => {
    const onVolumeChange = vi.fn()
    const { video } = setup({ initialMuted: true, onVolumeChange })
    await act(async () => {})
    emit(video, 'volumechange')
    expect(media.muted).toBe(true)
    startPlaying(video)
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeTruthy()
    expect(onVolumeChange).not.toHaveBeenCalled()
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
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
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
    const onVolumeChange = vi.fn()
    const view = render(
      <Activity mode="visible">
        <VideoPlayer
          initialMuted
          label="Waterfall"
          onVolumeChange={onVolumeChange}
          src="clip.webm"
        />
      </Activity>,
    )
    const video = view.container.querySelector('video')!
    await act(async () => {})
    startPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Unmute' }))
    media.currentTime = 2
    emit(video, 'timeupdate')
    await act(async () => {})
    onVolumeChange.mockClear()
    view.rerender(
      <Activity mode="hidden">
        <VideoPlayer
          initialMuted
          label="Waterfall"
          onVolumeChange={onVolumeChange}
          src="clip.webm"
        />
      </Activity>,
    )
    expect(media.paused).toBe(true)
    view.rerender(
      <Activity mode="visible">
        <VideoPlayer
          initialMuted
          label="Waterfall"
          onVolumeChange={onVolumeChange}
          src="clip.webm"
        />
      </Activity>,
    )
    await act(async () => {})
    expect(media.muted).toBe(false)
    expect(media.currentTime).toBe(2)
    expect(media.paused).toBe(true)
    expect(onVolumeChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('reloads a source that failed before the first play, so the error pauses it again', async () => {
    const calls: string[] = []
    const { video } = setup({
      children: <source src="bad.webm" type="video/webm" />,
      src: undefined,
    })
    const source = video.querySelector('source')!
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      calls.push('load')
      queueMicrotask(() => source.dispatchEvent(new Event('error')))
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
    act(() => {
      source.dispatchEvent(new Event('error'))
    })
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    await act(async () => {})
    expect(calls).toEqual(['load', 'play'])
    expect(media.paused).toBe(true)
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('does not reload a source that is loading', () => {
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    setup()
    load.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(load).not.toHaveBeenCalled()
  })

  it('does not report the starting sound when the browser reverts it after reading it back', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'volume', 'set').mockImplementation(function (
      this: HTMLMediaElement,
      value,
    ) {
      media.volume = value
      queueMicrotask(() => {
        media.volume = 1
      })
      queueMicrotask(() => this.dispatchEvent(new Event('volumechange')))
    })
    const onVolumeChange = vi.fn()
    setup({ initialMuted: true, initialVolume: 0.25, onVolumeChange })
    await act(async () => {})
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(onVolumeChange).not.toHaveBeenCalled()
  })

  it('reports a sound the reader changed during the first moments', async () => {
    const onVolumeChange = vi.fn()
    const { video } = setup({ initialVolume: 0.25, onVolumeChange })
    startPlaying(video)
    fireEvent.click(screen.getByRole('button', { name: 'Mute' }))
    await act(async () => {})
    expect(onVolumeChange).toHaveBeenCalledWith({ muted: true, volume: 0.25 })
  })

  it('reports a volume change made outside the player', () => {
    const onVolumeChange = vi.fn()
    const { video } = setup({ onVolumeChange })
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    media.volume = 0.4
    emit(video, 'volumechange')
    expect(onVolumeChange).toHaveBeenCalledWith({ muted: false, volume: 0.4 })
    emit(video, 'volumechange')
    expect(onVolumeChange).toHaveBeenCalledTimes(1)
  })

  it('ignores an error from a caption track or from a source that has a fallback after it', () => {
    const { video } = setup({
      children: (
        <>
          <source src="first.webm" type="video/webm" />
          <source src="second.mp4" type="video/mp4" />
          <track kind="captions" src="captions.vtt" />
        </>
      ),
      src: undefined,
    })
    startPlaying(video)
    const [first] = video.querySelectorAll('source')
    act(() => {
      video.querySelector('track')!.dispatchEvent(new Event('error'))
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

  it('does not report a starting sound the browser would not keep', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'volume', 'set').mockImplementation(() => {})
    const onVolumeChange = vi.fn()
    const { video } = setup({ initialVolume: 0.5, onVolumeChange })
    await act(async () => {})
    emit(video, 'volumechange')
    expect(onVolumeChange).not.toHaveBeenCalled()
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

    it('stays open when the source fails, so the speed can still be changed', () => {
      const { video } = setup()
      startPlaying(video)
      openSettings()
      emit(video, 'error')
      expect(screen.getByRole('menu')).toBeTruthy()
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
