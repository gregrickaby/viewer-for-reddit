import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  boxOf,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
  pressKey,
} from '@/components/design/story/play'
import { Still, VideoFrame } from '@/components/design/story/video-frame'
import { VideoControls } from '@/components/design/video-controls'

const WHITE = 'rgb(255, 255, 255)'

/** The look the owner approved, for the controls as they rest: nothing focused or hovered, the picture decoded and no fade running. */
async function expectControlsLook(canvasElement: HTMLElement, name: string) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  await waitFor(() =>
    expect(
      [...canvasElement.querySelectorAll('img')].every(
        (img) => img.complete && img.naturalWidth > 0,
      ),
    ).toBe(true),
  )
  await Promise.all([...canvasElement.querySelectorAll('img')].map((img) => img.decode()))
  await new Promise((resolve) => setTimeout(resolve, 500))
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await expectApprovedLook(canvasElement, name, { forcedStates: false })
}

const meta = preview.meta({
  title: 'Components/Video controls',
  component: VideoControls,
  args: {
    bigPlay: false,
    currentTime: 4,
    duration: 17,
    fullscreen: false,
    idle: false,
    muted: false,
    onFullscreenToggle: fn(),
    onMuteToggle: fn(),
    onPlayToggle: fn(),
    onSeek: fn(),
    onVolumeChange: fn(),
    status: 'playing',
    volume: 0.25,
    volumeOpen: false,
  },
  render: (args) => (
    <VideoFrame ratio="16-9" width={588}>
      <Still ratio="16-9" />
      <VideoControls {...args} />
    </VideoFrame>
  ),
})

/** The frame, and whether the player is wide enough to show the duration. */
function frameOf(canvasElement: HTMLElement) {
  const frame = canvasElement.querySelector<HTMLElement>('[data-frame]')!
  return { frame, wide: frame.getBoundingClientRect().width > 400 }
}

function rect(element: Element) {
  const { bottom, height, left, right, top, width } = element.getBoundingClientRect()
  return { bottom, height, left, right, top, width }
}

/**
 * A video that is playing and that no one has touched for a moment. Only the speaker stays, at
 * the bottom right: no bar, no shade. A muted clip shows the speaker with the x.
 *
 * @summary a playing video at rest: only the speaker
 */
export const Resting = meta.story({
  args: { idle: true, muted: true },
  play: async ({ canvas, canvasElement }) => {
    const { frame } = frameOf(canvasElement)
    const speaker = canvas.getByRole('button', { name: 'Unmute' })
    await expect(boxOf(speaker)).toEqual({ width: 42, height: 42 })
    const icon = speaker.querySelector('svg')!
    await expect(boxOf(icon)).toEqual({ width: 20, height: 20 })
    await expect(getComputedStyle(speaker).color).toBe(WHITE)
    // The 20px icon sits 15px from the right and the bottom edges: a 4px bar padding, a
    // 42px button and a 50px bar.
    await expect(Math.round(rect(frame).right - rect(icon).right)).toBe(15)
    await expect(Math.round(rect(frame).bottom - rect(icon).bottom)).toBe(15)
    const root = canvasElement.querySelector('[data-faded]')!
    await expect(root).toHaveAttribute('data-faded', 'true')
    const pause = canvas.getByRole('button', { name: 'Pause' })
    await expect(getComputedStyle(pause.parentElement!).opacity).toBe('0')
    await expect(getComputedStyle(pause.parentElement!).pointerEvents).toBe('none')
    // A tap where a hidden control sits reaches the picture, not the control.
    const picture = canvasElement.querySelector('img')!
    for (const hidden of [
      pause,
      canvas.getByRole('slider', { name: 'Seek' }),
      canvas.getByRole('button', { name: 'Enter fullscreen' }),
    ]) {
      const { height, left, top, width } = rect(hidden)
      await expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(picture)
    }
    await expect(getComputedStyle(root.firstElementChild!).opacity).toBe('0')
    await expectTapArea(speaker)
    await expectControlsLook(canvasElement, 'video-controls-resting')
  },
})

/**
 * A video that is playing with the controls up, as when the pointer is over it: the play
 * button, the progress bar, the time, fullscreen and the speaker. The bar is 50px tall; the
 * buttons are 42px with 20px icons, all white.
 *
 * @summary a playing video with its controls up
 */
export const Playing = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const { frame, wide } = frameOf(canvasElement)
    const pause = canvas.getByRole('button', { name: 'Pause' })
    const seek = canvas.getByRole('slider', { name: 'Seek' })
    const fullscreen = canvas.getByRole('button', { name: 'Enter fullscreen' })
    const mute = canvas.getByRole('button', { name: 'Mute' })
    const time = canvasElement.querySelector<HTMLElement>('[class*="time"]')!

    for (const button of [pause, fullscreen, mute]) {
      await expect(boxOf(button)).toEqual({ width: 42, height: 42 })
      await expect(boxOf(button.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
      await expect(getComputedStyle(button).color).toBe(WHITE)
    }
    // No captions, settings or other buttons.
    await expect(canvas.getAllByRole('button')).toHaveLength(3)

    // Left to right: play, progress, time, fullscreen, volume.
    const order = [pause, seek, time, fullscreen, mute].map((element) => rect(element).left)
    await expect(order).toEqual([...order].sort((a, b) => a - b))

    // The bar is 50px tall with 4px beside it, so the first icon is 24px from the left edge.
    const bar = pause.parentElement!.parentElement!
    await expect(boxOf(bar).height).toBe(50)
    await expect(Math.round(rect(bar).bottom - rect(frame).bottom)).toBe(0)
    await expect(Math.round(rect(pause).left - rect(frame).left)).toBe(4)
    await expect(Math.round(rect(frame).right - rect(mute).right)).toBe(4)
    await expect(Math.round(rect(frame).bottom - (rect(pause).top + 21))).toBe(25)

    // The track starts 16px after the play button, and is 4px thick, in #434343 under white.
    const thumb = 18
    await expect(Math.round(rect(seek).left + thumb / 2 - rect(pause).right)).toBe(16)
    await expect(Math.round(rect(time).left - (rect(seek).right - thumb / 2))).toBe(16)
    const track = getComputedStyle(seek)
    await expect(track.backgroundImage).toContain('rgb(67, 67, 67)')
    await expect(track.backgroundImage).toContain(WHITE)
    await expect(track.backgroundSize).toContain('4px')
    await expect(track.getPropertyValue('--thumb')).toBe('18px')

    await expect(seek).toHaveAttribute('aria-valuetext', '4 seconds of 17 seconds')
    const timeStyle = getComputedStyle(time)
    await expect(timeStyle.fontSize).toBe('14px')
    await expect(timeStyle.fontWeight).toBe('600')
    await expect(timeStyle.color).toBe(WHITE)
    await expect(time.textContent).toBe('0:04 / 0:17')
    if (wide) await expect(time.getBoundingClientRect().width).toBeGreaterThan(60)

    // The shade is 0.4 black at the bottom, clear 80px up.
    const scrim = canvasElement.querySelector('[data-faded]')!.firstElementChild!
    await expect(getComputedStyle(scrim).backgroundImage).toContain('rgba(0, 0, 0, 0.4) 40px')
    await expect(getComputedStyle(scrim).opacity).toBe('1')
    await expect(getComputedStyle(scrim).pointerEvents).toBe('none')

    await expectTapArea(pause)
    await expectTapArea(mute)
    await expectControlsLook(canvasElement, 'video-controls-playing')
  },
})

/**
 * Hovering a button grows it by a fifth over 150 ms. It needs a real mouse, so it runs only
 * where the pointer can hover.
 *
 * @summary a hovered button grows
 */
export const Hovered = meta.story({
  play: async ({ canvas }) => {
    const pause = canvas.getByRole('button', { name: 'Pause' })
    await expect(getComputedStyle(pause).transitionDuration).toBe('0.15s')
    if (!(await hoverWithMouse(pause))) return
    await waitFor(() => expect(getComputedStyle(pause).scale).toBe('1.2'))
  },
})

/**
 * Keyboard focus draws a white ring with a dark band on both sides, so it shows on a bright
 * picture. It needs a real key press, so it runs only where one can be sent.
 *
 * @summary a control with keyboard focus
 */
export const Focused = meta.story({
  play: async ({ canvas }) => {
    // A key press first, so the focus that follows counts as the keyboard's.
    if (!(await pressKey('Shift'))) return
    const focused = canvas.getByRole('button', { name: 'Pause' })
    focused.focus()
    await expect(focused.matches(':focus-visible')).toBe(true)
    const style = getComputedStyle(focused)
    await expect(style.outlineStyle).toBe('solid')
    await expect(style.outlineColor).toBe(WHITE)
    await expect(style.boxShadow).toContain('inset')
    await expect(style.boxShadow).toContain('rgba(0, 0, 0, 0.8)')
  },
})

/**
 * A paused video keeps its controls up, even when no one has touched it, and shows the play
 * glyph.
 *
 * @summary a paused video
 */
export const Paused = meta.story({
  args: { idle: true, status: 'paused' },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const play = canvas.getByRole('button', { name: 'Play' })
    await expect(canvasElement.querySelector('[data-faded]')).toHaveAttribute('data-faded', 'false')
    await expect(getComputedStyle(play.parentElement!).opacity).toBe('1')
    await userEvent.click(play)
    await expect(args.onPlayToggle).toHaveBeenCalledTimes(1)
    await expectControlsLook(canvasElement, 'video-controls-paused')
  },
})

/**
 * An ended video shows the replay glyph and the full time.
 *
 * @summary an ended video with the replay button
 */
export const Ended = meta.story({
  args: { currentTime: 17, idle: true, status: 'ended' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole('button', { name: 'Replay' })).toBeVisible()
    await expect(canvasElement.querySelector('[data-faded]')).toHaveAttribute('data-faded', 'false')
    await expect(canvas.getByRole('slider', { name: 'Seek' })).toHaveAttribute(
      'aria-valuetext',
      '17 seconds of 17 seconds',
    )
    await expectControlsLook(canvasElement, 'video-controls-ended')
  },
})

/**
 * A muted video shows the speaker with the x, and the volume slider is empty.
 *
 * @summary a muted video
 */
export const Muted = meta.story({
  args: { muted: true },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const speaker = canvas.getByRole('button', { name: 'Unmute' })
    await expect(boxOf(speaker.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
    await expect(canvas.getByLabelText('Volume')).toHaveValue('0')
    await userEvent.click(speaker)
    await expect(args.onMuteToggle).toHaveBeenCalledTimes(1)
    await expectControlsLook(canvasElement, 'video-controls-muted')
  },
})

/**
 * The volume pop-up above the speaker: a vertical slider on a 60% black panel, 2px above the
 * button and centered on it. The track is 2px wide and 90px tall.
 *
 * @summary the volume pop-up open
 */
export const VolumeOpen = meta.story({
  args: { volumeOpen: true },
  play: async ({ canvas, canvasElement }) => {
    const mute = canvas.getByRole('button', { name: 'Mute' })
    const slider = canvas.getByRole('slider', { name: 'Volume' })
    const popup = slider.parentElement!.parentElement!
    await expect(popup).toBeVisible()
    const panel = getComputedStyle(popup)
    await expect(panel.backgroundColor).toBe('rgba(0, 0, 0, 0.6)')
    await expect(panel.borderRadius).toBe('8px')
    await expect(panel.paddingTop).toBe('16px')
    await expect(panel.paddingLeft).toBe('8px')
    await expect(boxOf(popup)).toEqual({ width: 52, height: 122 })
    await expect(Math.round(rect(mute).top - rect(popup).bottom)).toBe(2)
    await expect(
      Math.abs(rect(popup).left + rect(popup).width / 2 - (rect(mute).left + 21)),
    ).toBeLessThan(1.5)
    // The slider is turned upright: 90px of track plus the thumb's overhang, 36px across.
    await expect(boxOf(slider).width).toBe(36)
    await expect(Math.round(rect(slider).height)).toBe(Math.round(90 + 14.4))
    await expect(canvasElement.querySelector('[data-open]')).toHaveAttribute('data-open', 'true')
    await expect(slider).toHaveValue('0.5')
    await expect(slider).toHaveAttribute('aria-valuetext', '25 percent')
    await expect(getComputedStyle(slider).backgroundImage).toContain('rgb(67, 67, 67)')
    await expectControlsLook(canvasElement, 'video-controls-volume-open')
  },
})

/**
 * Before the first play the picture has a 32px play button in the middle and no bar.
 *
 * @summary the big play button over the poster
 */
export const BigPlay = meta.story({
  args: { bigPlay: true, currentTime: 0, status: 'paused' },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const { frame } = frameOf(canvasElement)
    const button = canvas.getByRole('button', { name: 'Play' })
    const icon = button.querySelector('svg')!
    await expect(boxOf(icon)).toEqual({ width: 32, height: 32 })
    await expect(getComputedStyle(button).color).toBe(WHITE)
    await expect(getComputedStyle(icon).filter).toContain('drop-shadow')
    await expect(
      Math.abs(rect(icon).left + 16 - (rect(frame).left + rect(frame).width / 2)),
    ).toBeLessThan(1)
    await expect(
      Math.abs(rect(icon).top + 16 - (rect(frame).top + rect(frame).height / 2)),
    ).toBeLessThan(1)
    await expect(canvas.queryByRole('slider')).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'Mute' })).toBeNull()
    await userEvent.click(button)
    await expect(args.onPlayToggle).toHaveBeenCalledTimes(1)
    await expectControlsLook(canvasElement, 'video-controls-big-play')
  },
})

/**
 * At 390px wide, such as a phone, a paused video at 0:00: the play glyph, the progress bar,
 * the current time without the duration, fullscreen and the speaker, in one row 25px above
 * the bottom edge. The row has room for one more button before the bar gives up width.
 *
 * @summary a paused video on a phone: no duration, the bar stays
 */
export const Narrow = meta.story({
  args: { currentTime: 0, idle: true, status: 'paused' },
  render: (args) => (
    <VideoFrame ratio="9-16" width={390}>
      <Still ratio="9-16" />
      <VideoControls {...args} />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { frame } = frameOf(canvasElement)
    await expect(rect(frame).width).toBeLessThanOrEqual(390)
    const play = canvas.getByRole('button', { name: 'Play' })
    const seek = canvas.getByRole('slider', { name: 'Seek' })
    const fullscreen = canvas.getByRole('button', { name: 'Enter fullscreen' })
    const mute = canvas.getByRole('button', { name: 'Mute' })
    const time = canvasElement.querySelector<HTMLElement>('[class*="time"]')!
    const duration = time.querySelector<HTMLElement>('[class*="duration"]')!

    await expect(getComputedStyle(duration).display).toBe('none')
    await expect(time.innerText).toBe('0:00')
    // The progress bar stays and takes what is left.
    await expect(rect(seek).width).toBeGreaterThan(100)
    await expect(rect(seek).left).toBeGreaterThan(rect(play).right - 12)
    await expect(rect(seek).right).toBeLessThan(rect(time).left + 12)
    // Fullscreen and the speaker are 42px apart, and the row is 25px above the bottom.
    await expect(Math.round(rect(mute).left + 21 - (rect(fullscreen).left + 21))).toBe(42)
    await expect(Math.round(rect(frame).bottom - (rect(mute).top + 21))).toBe(25)
    await expect(canvas.queryByRole('button', { name: 'Settings' })).toBeNull()
    // The big play button is only for a video that has not played yet.
    await expect(boxOf(play.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
    await expectTapArea(mute)
    await expectControlsLook(canvasElement, 'video-controls-narrow')
  },
})
