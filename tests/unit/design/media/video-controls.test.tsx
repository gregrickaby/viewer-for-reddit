// @vitest-environment happy-dom

import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  formatClock,
  isSilent,
  playLabel,
  sliderFromVolume,
  timeText,
  VideoControls,
  volumeFromSlider,
  volumeKeyTarget,
} from '@/components/design/media/video-controls'

afterEach(cleanup)

const handlers = {
  onFullscreenToggle: vi.fn(),
  onMuteToggle: vi.fn(),
  onPlayToggle: vi.fn(),
  onSeek: vi.fn(),
  onVolumeChange: vi.fn(),
}

const base = {
  ...handlers,
  bigPlay: false,
  currentTime: 4,
  duration: 17,
  fullscreen: false,
  idle: false,
  muted: false,
  status: 'playing' as const,
  volume: 0.25,
  volumeOpen: false,
}

describe('formatClock', () => {
  it('writes minutes and two-digit seconds', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(4)).toBe('0:04')
    expect(formatClock(17.9)).toBe('0:17')
    expect(formatClock(77)).toBe('1:17')
    expect(formatClock(600)).toBe('10:00')
  })

  it('adds hours from an hour up', () => {
    expect(formatClock(3600)).toBe('1:00:00')
    expect(formatClock(3725)).toBe('1:02:05')
  })

  it('reads an unknown or negative time as zero', () => {
    expect(formatClock(Number.NaN)).toBe('0:00')
    expect(formatClock(Number.POSITIVE_INFINITY)).toBe('0:00')
    expect(formatClock(-3)).toBe('0:00')
  })
})

describe('timeText', () => {
  it('says seconds, minutes and hours out loud', () => {
    expect(timeText(4, 17)).toBe('4 seconds of 17 seconds')
    expect(timeText(1, 60)).toBe('1 second of 1 minute')
    expect(timeText(65, 3725)).toBe('1 minute 5 seconds of 1 hour 2 minutes 5 seconds')
    expect(timeText(3600, 7200)).toBe('1 hour of 2 hours')
    expect(timeText(0, 0)).toBe('0 seconds of 0 seconds')
  })
})

describe('names and sound helpers', () => {
  it('names the play button for what it does next', () => {
    expect(playLabel('playing')).toBe('Pause')
    expect(playLabel('paused')).toBe('Play')
    expect(playLabel('ended')).toBe('Replay')
  })

  it('counts a volume of 0 as silent', () => {
    expect(isSilent(false, 0)).toBe(true)
    expect(isSilent(true, 0.5)).toBe(true)
    expect(isSilent(false, 0.5)).toBe(false)
  })

  it('turns slider positions into volumes on a quadratic curve and back', () => {
    expect(volumeFromSlider(0.5)).toBe(0.25)
    expect(volumeFromSlider(2)).toBe(1)
    expect(volumeFromSlider(-1)).toBe(0)
    expect(sliderFromVolume(0.25)).toBe(0.5)
    expect(sliderFromVolume(4)).toBe(1)
  })

  it('moves the slider a tenth with the arrow keys and ignores other keys', () => {
    expect(volumeKeyTarget('ArrowUp', 0.5)).toBe(0.6)
    expect(volumeKeyTarget('ArrowRight', 0.95)).toBe(1)
    expect(volumeKeyTarget('ArrowDown', 0.5)).toBe(0.4)
    expect(volumeKeyTarget('ArrowLeft', 0.05)).toBe(0)
    expect(volumeKeyTarget('a', 0.5)).toBeNull()
  })
})

describe('video controls', () => {
  it('shows pause while playing, play while paused, and replay at the end', () => {
    const { rerender } = render(<VideoControls {...base} />)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    rerender(<VideoControls {...base} status="paused" />)
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    rerender(<VideoControls {...base} status="ended" />)
    expect(screen.getByRole('button', { name: 'Replay' })).toBeTruthy()
  })

  it('writes the time and the duration', () => {
    render(<VideoControls {...base} />)
    expect(screen.getByText('0:04').textContent).toBe('0:04 / 0:17')
  })

  it('describes the progress bar in words', () => {
    render(<VideoControls {...base} />)
    const slider = screen.getByRole('slider', { name: 'Seek' })
    expect(slider.getAttribute('aria-valuetext')).toBe('4 seconds of 17 seconds')
    expect(slider.getAttribute('max')).toBe('17')
  })

  it('seeks to the value the bar reports', () => {
    render(<VideoControls {...base} />)
    fireEvent.change(screen.getByRole('slider', { name: 'Seek' }), { target: { value: '9' } })
    expect(handlers.onSeek).toHaveBeenCalledWith(9)
  })

  it('names the speaker and the fullscreen button for what they do next', () => {
    const { rerender } = render(<VideoControls {...base} />)
    expect(screen.getByRole('button', { name: 'Mute' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Enter fullscreen' })).toBeTruthy()
    rerender(<VideoControls {...base} fullscreen muted />)
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Exit fullscreen' })).toBeTruthy()
    rerender(<VideoControls {...base} muted={false} volume={0} />)
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeTruthy()
  })

  it('shows the volume slider at the square root of the volume, and empty when muted', () => {
    const { rerender } = render(<VideoControls {...base} volume={0.25} />)
    const slider = screen.getByRole('slider', { name: 'Volume' }) as HTMLInputElement
    expect(slider.value).toBe('0.5')
    expect(slider.getAttribute('aria-valuetext')).toBe('25 percent')
    rerender(<VideoControls {...base} muted volume={0.25} />)
    expect(slider.value).toBe('0')
    expect(slider.getAttribute('aria-valuetext')).toBe('Muted')
  })

  it('reports a dragged volume on the curve', () => {
    render(<VideoControls {...base} />)
    fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '0.6' } })
    expect(handlers.onVolumeChange).toHaveBeenCalledWith(0.36)
  })

  it('steps the volume with the arrow keys, a tenth of the slider at a time', () => {
    render(<VideoControls {...base} volume={0.25} />)
    const slider = screen.getByRole('slider', { name: 'Volume' })
    fireEvent.keyDown(slider, { key: 'ArrowUp' })
    expect(handlers.onVolumeChange).toHaveBeenLastCalledWith(0.36)
    fireEvent.keyDown(slider, { key: 'ArrowDown' })
    expect(handlers.onVolumeChange).toHaveBeenLastCalledWith(0.16)
    handlers.onVolumeChange.mockClear()
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(handlers.onVolumeChange).not.toHaveBeenCalled()
  })

  it('fades only while playing and idle', () => {
    const { container, rerender } = render(<VideoControls {...base} idle />)
    expect(container.firstElementChild?.getAttribute('data-faded')).toBe('true')
    rerender(<VideoControls {...base} idle status="paused" />)
    expect(container.firstElementChild?.getAttribute('data-faded')).toBe('false')
    rerender(<VideoControls {...base} idle status="ended" />)
    expect(container.firstElementChild?.getAttribute('data-faded')).toBe('false')
    rerender(<VideoControls {...base} />)
    expect(container.firstElementChild?.getAttribute('data-faded')).toBe('false')
  })

  it('shows only the big play button before the first play', () => {
    render(<VideoControls {...base} bigPlay status="paused" />)
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Mute' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(handlers.onPlayToggle).toHaveBeenCalledTimes(1)
  })

  it('reports the pointer on and off the bar, the volume and the drags', () => {
    const onBarHoverChange = vi.fn()
    const onSeekDrag = vi.fn()
    const onVolumeDrag = vi.fn()
    const onVolumeOpenChange = vi.fn()
    render(
      <VideoControls
        {...base}
        onBarHoverChange={onBarHoverChange}
        onSeekDrag={onSeekDrag}
        onVolumeDrag={onVolumeDrag}
        onVolumeOpenChange={onVolumeOpenChange}
      />,
    )
    const bar = screen.getByRole('button', { name: 'Pause' }).closest('div')!.parentElement!
    fireEvent.pointerEnter(bar)
    fireEvent.pointerLeave(bar)
    expect(onBarHoverChange.mock.calls).toEqual([[true], [false]])

    const seek = screen.getByRole('slider', { name: 'Seek' })
    fireEvent.pointerDown(seek)
    fireEvent.pointerUp(seek)
    fireEvent.pointerDown(seek)
    fireEvent.pointerCancel(seek)
    expect(onSeekDrag.mock.calls).toEqual([[true], [false], [true], [false]])

    const volume = screen.getByRole('slider', { name: 'Volume' })
    fireEvent.pointerDown(volume)
    fireEvent.pointerUp(volume)
    fireEvent.pointerCancel(volume)
    expect(onVolumeDrag.mock.calls).toEqual([[true], [false], [false]])

    const group = screen.getByRole('button', { name: 'Mute' }).parentElement!
    fireEvent.pointerEnter(group, { pointerType: 'mouse' })
    fireEvent.pointerLeave(group, { pointerType: 'mouse' })
    fireEvent.pointerEnter(group, { pointerType: 'touch' })
    fireEvent.pointerLeave(group, { pointerType: 'touch' })
    expect(onVolumeOpenChange.mock.calls).toEqual([[true], [false]])
  })

  it('works when the optional handlers are left out', () => {
    render(<VideoControls {...base} />)
    const bar = screen.getByRole('button', { name: 'Pause' }).closest('div')!.parentElement!
    fireEvent.pointerEnter(bar)
    fireEvent.pointerDown(screen.getByRole('slider', { name: 'Seek' }))
    fireEvent.pointerDown(screen.getByRole('slider', { name: 'Volume' }))
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'Mute' }).parentElement!)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })

  it('starts a drag only for the primary button, so a right click cannot leave the bar stuck', () => {
    const onSeekDrag = vi.fn()
    const onVolumeDrag = vi.fn()
    render(<VideoControls {...base} onSeekDrag={onSeekDrag} onVolumeDrag={onVolumeDrag} />)
    for (const name of ['Seek', 'Volume']) {
      const slider = screen.getByRole('slider', { name })
      fireEvent.pointerDown(slider, { button: 2 })
      fireEvent.pointerDown(slider, { button: 0, ctrlKey: true })
    }
    expect(onSeekDrag).not.toHaveBeenCalled()
    expect(onVolumeDrag).not.toHaveBeenCalled()
    fireEvent.pointerDown(screen.getByRole('slider', { name: 'Seek' }), { button: 0 })
    fireEvent.pointerDown(screen.getByRole('slider', { name: 'Volume' }), { button: 0 })
    expect(onSeekDrag).toHaveBeenCalledWith(true)
    expect(onVolumeDrag).toHaveBeenCalledWith(true)
  })

  it('puts the speaker before the volume slider, so Tab reaches the slider', () => {
    render(<VideoControls {...base} />)
    const speaker = screen.getByRole('button', { name: 'Mute' })
    const slider = screen.getByRole('slider', { name: 'Volume' })
    expect(speaker.compareDocumentPosition(slider) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('disables the progress bar when the length is unknown or endless', () => {
    const { rerender } = render(<VideoControls {...base} currentTime={5} duration={0} />)
    const slider = () => screen.getByRole('slider', { name: 'Seek' }) as HTMLInputElement
    expect(slider().disabled).toBe(true)
    expect(slider().value).toBe('0')
    rerender(<VideoControls {...base} currentTime={5} duration={Number.POSITIVE_INFINITY} />)
    expect(slider().disabled).toBe(true)
    expect(slider().value).toBe('0')
    expect(slider().getAttribute('max')).toBe('1')
    rerender(<VideoControls {...base} />)
    expect(slider().disabled).toBe(false)
  })

  it('has no captions or settings buttons', () => {
    render(<VideoControls {...base} />)
    expect(
      screen.getAllByRole('button').map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Pause', 'Enter fullscreen', 'Mute'])
  })
})

describe('drag preview', () => {
  const seeks: number[] = []
  let seekingNow = false

  beforeEach(() => {
    seeks.length = 0
    seekingNow = false
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const preview = this.hasAttribute('data-preview')
      const width = preview ? 130 : 400
      return { bottom: 50, height: 50, left: 0, right: width, top: 0, width, x: 0, y: 0 } as DOMRect
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get(this: HTMLElement) {
        return this.hasAttribute('data-preview') ? 130 : 400
      },
    })
    vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
    vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set').mockImplementation(function (
      this: HTMLMediaElement,
      value,
    ) {
      seeks.push(value)
      seekingNow = true
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth')
  })

  function bar() {
    return screen.getByRole('slider', { name: 'Seek' })
  }

  function preview(container: HTMLElement) {
    return container.querySelector<HTMLElement>('[data-preview]')!
  }

  function chip(container: HTMLElement) {
    return preview(container).querySelector('[data-preview-time]')!.textContent
  }

  function hover(x: number, type = 'mouse') {
    fireEvent.pointerMove(bar(), { clientX: x, pointerType: type })
  }

  // The track runs 9px in from each end of the 400px bar, so 200 is the middle.
  const MIDDLE = 200

  it('stays out of sight until the pointer is on the bar', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    expect(preview(container).hidden).toBe(true)
    hover(MIDDLE)
    expect(preview(container).hidden).toBe(false)
    expect(chip(container)).toBe('0:08')
    fireEvent.pointerLeave(bar(), { pointerType: 'mouse' })
    expect(preview(container).hidden).toBe(true)
  })

  it('hides the preview from screen readers', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    hover(MIDDLE)
    expect(preview(container).getAttribute('aria-hidden')).toBe('true')
  })

  it('reads the time from the pointer, and keeps it between the ends', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    hover(9)
    expect(chip(container)).toBe('0:00')
    hover(-50)
    expect(chip(container)).toBe('0:00')
    hover(391)
    expect(chip(container)).toBe('0:17')
    hover(900)
    expect(chip(container)).toBe('0:17')
    hover(9 + 382 / 4)
    expect(chip(container)).toBe('0:04')
  })

  it('centers on the pointer and stays inside the player at both ends', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    hover(MIDDLE)
    expect(preview(container).style.left).toBe('200px')
    hover(5)
    expect(preview(container).style.left).toBe('65px')
    hover(398)
    expect(preview(container).style.left).toBe('335px')
  })

  it('loads the preview video on the first hover and not before', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    const video = preview(container).querySelector('video')!
    expect(video.getAttribute('preload')).toBe('none')
    expect(video.muted).toBe(true)
    hover(MIDDLE)
    expect(video.getAttribute('preload')).toBe('auto')
  })

  it('shows the video only once it can play', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    hover(MIDDLE)
    const video = preview(container).querySelector('video')!
    expect(video.hidden).toBe(true)
    fireEvent(video, new Event('canplay'))
    expect(video.hidden).toBe(false)
  })

  it('shows only the time chip without a preview file, or when the file fails', () => {
    const { container, rerender } = render(<VideoControls {...base} />)
    hover(MIDDLE)
    expect(preview(container).querySelector('video')).toBeNull()
    expect(chip(container)).toBe('0:08')
    rerender(<VideoControls {...base} preview="preview.webm" />)
    const video = preview(container).querySelector('video')!
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
    expect(preview(container).querySelector('video')).toBeNull()
    expect(chip(container)).toBe('0:08')
  })

  it('shows nothing for a touch, or before the length is known', () => {
    const { container, rerender } = render(<VideoControls {...base} preview="preview.webm" />)
    hover(MIDDLE, 'touch')
    expect(preview(container).hidden).toBe(true)
    rerender(<VideoControls {...base} duration={0} preview="preview.webm" />)
    hover(MIDDLE)
    expect(preview(container).hidden).toBe(true)
  })

  it('seeks the preview video to the pointed time, one seek at a time', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    hover(MIDDLE)
    const video = preview(container).querySelector('video')!
    expect(seeks).toEqual([8.5])
    hover(9)
    hover(391)
    expect(seeks).toEqual([8.5])
    seekingNow = false
    fireEvent(video, new Event('seeked'))
    expect(seeks).toEqual([8.5, 17])
    fireEvent(video, new Event('seeked'))
    expect(seeks).toEqual([8.5, 17])
    hover(9)
    expect(seeks).toEqual([8.5, 17, 0])
    expect(seekingNow).toBe(true)
  })

  it('holds the latest time until the preview video knows its length', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(0)
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    hover(MIDDLE)
    hover(391)
    expect(seeks).toEqual([])
    fireEvent(preview(container).querySelector('video')!, new Event('loadedmetadata'))
    expect(seeks).toEqual([17])
  })

  it('follows a drag past the ends of the bar, and goes away when it ends off the bar', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    fireEvent.pointerDown(bar(), { button: 0, clientX: MIDDLE, pointerType: 'mouse' })
    expect(preview(container).hidden).toBe(false)
    fireEvent.pointerLeave(bar(), { pointerType: 'mouse' })
    expect(preview(container).hidden).toBe(false)
    fireEvent.pointerMove(document, { clientX: 391, clientY: 500, pointerType: 'mouse' })
    expect(chip(container)).toBe('0:17')
    fireEvent.pointerUp(document, { clientX: 391, clientY: 500, pointerType: 'mouse' })
    expect(preview(container).hidden).toBe(true)
  })

  it('stays while the drag ends on the bar', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    fireEvent.pointerDown(bar(), { button: 0, clientX: MIDDLE, pointerType: 'mouse' })
    fireEvent.pointerUp(document, { clientX: MIDDLE, clientY: 25, pointerType: 'mouse' })
    expect(preview(container).hidden).toBe(false)
  })

  it('goes away when a drag is cancelled', () => {
    const { container } = render(<VideoControls {...base} preview="preview.webm" />)
    fireEvent.pointerDown(bar(), { button: 0, clientX: MIDDLE, pointerType: 'mouse' })
    fireEvent.pointerCancel(document, { pointerType: 'mouse' })
    expect(preview(container).hidden).toBe(true)
  })

  it('does not break the hover that keeps the bar up', () => {
    const onBarHoverChange = vi.fn()
    render(<VideoControls {...base} onBarHoverChange={onBarHoverChange} preview="p.webm" />)
    hover(MIDDLE)
    expect(onBarHoverChange).toHaveBeenCalledWith(true)
  })
})

describe('drag preview state', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ bottom: 50, height: 50, left: 0, right: 400, top: 0, width: 400 }) as DOMRect,
    )
    vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockReturnValue(4)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('comes back with no preview and no drag after the page was hidden', () => {
    const tree = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <VideoControls {...base} preview="preview.webm" />
      </Activity>
    )
    const { container, rerender } = render(tree('visible'))
    const bar = screen.getByRole('slider', { name: 'Seek' })
    fireEvent.pointerDown(bar, { button: 0, clientX: 200, pointerType: 'mouse' })
    expect(container.querySelector<HTMLElement>('[data-preview]')!.hidden).toBe(false)
    rerender(tree('hidden'))
    rerender(tree('visible'))
    expect(container.querySelector<HTMLElement>('[data-preview]')!.hidden).toBe(true)
    fireEvent.pointerMove(document, { clientX: 300, pointerType: 'mouse' })
    expect(container.querySelector<HTMLElement>('[data-preview]')!.hidden).toBe(true)
  })

  it('forgets a seek that was waiting when the preview file fails or changes', () => {
    const seeks: number[] = []
    vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set').mockImplementation((value) => {
      seeks.push(value)
    })
    const { container, rerender } = render(<VideoControls {...base} preview="a.webm" />)
    const bar = screen.getByRole('slider', { name: 'Seek' })
    fireEvent.pointerMove(bar, { clientX: 200, pointerType: 'mouse' })
    fireEvent.pointerMove(bar, { clientX: 391, pointerType: 'mouse' })
    expect(seeks).toEqual([8.5])
    // The first seek never finishes: a new file starts with nothing waiting.
    rerender(<VideoControls {...base} preview="b.webm" />)
    fireEvent.pointerMove(bar, { clientX: 9, pointerType: 'mouse' })
    expect(seeks).toEqual([8.5, 0])
    const video = container.querySelector('[data-preview] video')!
    fireEvent.pointerMove(bar, { clientX: 391, pointerType: 'mouse' })
    act(() => {
      video.dispatchEvent(new Event('error'))
    })
    expect(container.querySelector('[data-preview] video')).toBeNull()
  })
})
