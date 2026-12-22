import { useState, type ComponentProps } from 'react'
import { expect, fireEvent, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { VideoControls } from '@/components/design/media/video-controls'
import {
  boxOf,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
  pressKey,
  atRest,
} from '@/components/design/story/play'
import { Still, VideoFrame } from '@/components/design/story/video-frame'

const WHITE = 'rgb(255, 255, 255)'

function frames(count: number) {
  return new Promise<void>((resolve) => {
    const next = (left: number) =>
      requestAnimationFrame(() => (left > 1 ? next(left - 1) : resolve()))
    next(count)
  })
}

/**
 * Paints the page once more with an invisible change. Chromium draws the settings menu's corner
 * two ways at the frame's rounded corner: the bad one matches the menu forced to `overflow-y:
 * scroll`, survives a 5 second wait, and goes away with one more paint.
 */
async function repaint() {
  const outline = document.body.style.outline
  document.body.style.outline = '1px solid transparent'
  await frames(2)
  document.body.style.outline = outline
  await frames(2)
}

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
  await frames(2)
  await repaint()
  await expectApprovedLook(canvasElement, name, { forcedStates: false })
}

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Molecules/Video controls',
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
    // No settings or other buttons.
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
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const pause = canvas.getByRole('button', { name: 'Pause' })
    await expect(getComputedStyle(pause).transitionDuration).toBe('0.15s')
    if (!(await hoverWithMouse(pause))) return
    await atRest(pause)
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
  tags: HIDDEN,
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
  tags: HIDDEN,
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

type ControlsProps = ComponentProps<typeof VideoControls>

/** The controls with their menu state kept, as the player keeps it, so the menu can be driven. */
function WithMenu({
  args,
  ratio,
  width,
}: {
  args: ControlsProps
  ratio: '16-9' | '9-16'
  width: number
}) {
  const [open, setOpen] = useState(args.settingsOpen ?? false)
  const [speed, setSpeed] = useState(args.speed ?? 1)
  const [quality, setQuality] = useState<string | null>(args.quality ?? null)
  return (
    <VideoFrame ratio={ratio} width={width}>
      <Still ratio={ratio} />
      <VideoControls
        {...args}
        onQualityChange={(next) => {
          setQuality(next)
          args.onQualityChange?.(next)
        }}
        onSettingsOpenChange={(next) => {
          setOpen(next)
          args.onSettingsOpenChange?.(next)
        }}
        onSpeedChange={(next) => {
          setSpeed(next)
          args.onSpeedChange?.(next)
        }}
        quality={quality}
        settingsOpen={open}
        speed={speed}
      />
    </VideoFrame>
  )
}

const QUALITIES = ['480p', '1080p', '720p', '360p']

const withQuality = {
  onQualityChange: fn(),
  onSettingsOpenChange: fn(),
  onSpeedChange: fn(),
  qualities: QUALITIES,
}

const speedOnly = { onSettingsOpenChange: fn(), onSpeedChange: fn() }

function rowPitch(menu: HTMLElement) {
  return rect(menu.querySelector('[role^="menuitem"]')!).height
}

/** What the menu's panel must look like in every view: a 60% black box, radius 4, white text. */
async function expectPanel(menu: HTMLElement, gear: HTMLElement, frame: HTMLElement) {
  const panel = getComputedStyle(menu)
  await expect(panel.backgroundColor).toBe('rgba(0, 0, 0, 0.6)')
  await expect(panel.borderRadius).toBe('4px')
  await expect(panel.color).toBe(WHITE)
  await expect(panel.fontSize).toBe('14px')
  // Fully inside the player, and hanging off the gear's top edge, centered when there is room.
  await expect(rect(menu).left).toBeGreaterThanOrEqual(rect(frame).left)
  await expect(rect(menu).right).toBeLessThanOrEqual(rect(frame).right)
  await expect(rect(menu).top).toBeGreaterThanOrEqual(rect(frame).top)
  // On the gear's top edge, or sunk into its empty top when a short player needs the room.
  await expect(rect(menu).bottom - rect(gear).top).toBeLessThanOrEqual(6.5)
  await expect(rect(menu).bottom - rect(gear).top).toBeGreaterThanOrEqual(-0.5)

  const center = rect(gear).left + rect(gear).width / 2
  const free =
    rect(menu).left > rect(frame).left + 4.5 && rect(menu).right < rect(frame).right - 4.5
  if (rect(menu).width === 208 && free) {
    await expect(Math.abs(rect(menu).left + 104 - center)).toBeLessThan(1)
  }
}

/** Leaves the pointer off the bar, as a real one is when the story's reader looks away. */
async function leave(
  userEvent: { unhover: (element: Element) => Promise<void> },
  canvasElement: HTMLElement,
) {
  await userEvent.unhover(frameOf(canvasElement).frame)
}

/**
 * The gear sits between the time and the fullscreen button, 42px square with a 20px icon. It
 * shows when the menu has a row, and it fades with the other controls.
 *
 * @summary the settings gear in the bar, menu closed
 */
export const SettingsGear = meta.story({
  args: withQuality,
  render: (args) => <WithMenu args={args} ratio="16-9" width={588} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { frame } = frameOf(canvasElement)
    const gear = canvas.getByRole('button', { name: 'Settings' })
    const fullscreen = canvas.getByRole('button', { name: 'Enter fullscreen' })
    const time = canvasElement.querySelector<HTMLElement>('[class*="time"]')!
    await expect(boxOf(gear)).toEqual({ width: 42, height: 42 })
    await expect(boxOf(gear.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
    await expect(getComputedStyle(gear).color).toBe(WHITE)
    await expect(gear).toHaveAttribute('aria-haspopup', 'menu')
    await expect(gear).toHaveAttribute('aria-expanded', 'false')
    await expect(canvas.queryByRole('menu')).toBeNull()
    // Time, gear, fullscreen, speaker: 42px apart, the gear's center 109px from the right edge.
    await expect(rect(time).right).toBeLessThan(rect(gear).left)
    await expect(Math.round(rect(fullscreen).left - rect(gear).left)).toBe(42)
    await expect(Math.round(rect(frame).right - (rect(gear).left + 21))).toBe(109)
    await expect(Math.round(rect(frame).bottom - (rect(gear).top + 21))).toBe(25)
    await expectTapArea(gear)
    await userEvent.unhover(gear)
    await expectControlsLook(canvasElement, 'video-controls-settings-gear')
  },
})

/** ArrowDown on the gear opens the menu and enters it, the arrows, Home and End move between rows, ArrowRight opens a list and ArrowLeft goes back, and Escape closes the menu onto the gear. */
export const SettingsKeyboard = SettingsGear.extend({
  name: 'Settings menu with the keyboard',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvas, canvasElement, userEvent }) => {
    const gear = canvas.getByRole('button', { name: 'Settings' })
    gear.focus()
    await userEvent.keyboard('{ArrowDown}')
    const quality = await canvas.findByRole('menuitem', { name: /Video quality/ })
    const speed = canvas.getByRole('menuitem', { name: /Playback speed/ })
    await waitFor(() => expect(document.activeElement).toBe(quality))
    await userEvent.keyboard('{ArrowDown}')
    await expect(document.activeElement).toBe(speed)
    await userEvent.keyboard('{ArrowDown}')
    await expect(document.activeElement).toBe(quality)
    await userEvent.keyboard('{End}')
    await expect(document.activeElement).toBe(speed)
    await userEvent.keyboard('{Home}')
    await expect(document.activeElement).toBe(quality)
    await userEvent.keyboard('{ArrowRight}')
    const auto = await canvas.findByRole('menuitemradio', { name: 'Auto' })
    await waitFor(() => expect(document.activeElement).toBe(auto))
    await expect(auto).toHaveAttribute('aria-checked', 'true')
    await userEvent.keyboard('{ArrowLeft}')
    await waitFor(() =>
      expect(document.activeElement).toBe(canvas.getByRole('menuitem', { name: /Video quality/ })),
    )
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    await expect(document.activeElement).toBe(gear)
    await leave(userEvent, canvasElement)
  },
})

/** Tab leaves the menu and closes it, and the page goes on from the gear. It needs a real key press, so it runs only where one can be sent. */
export const SettingsTab = SettingsGear.extend({
  name: 'Tab closes the settings menu',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvas, canvasElement, userEvent }) => {
    const gear = canvas.getByRole('button', { name: 'Settings' })
    gear.focus()
    await userEvent.keyboard('{ArrowDown}')
    await canvas.findByRole('menu')
    for (const row of canvas.getAllByRole('menuitem'))
      await expect(row).toHaveAttribute('tabindex', '-1')
    // Safari's Tab skips buttons, so where it leaves the player is the browser's to say.
    if ((await pressKey('Tab')) && navigator.userAgent.includes('Chrome/')) {
      await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
      await expect(document.activeElement).toBe(
        canvas.getByRole('button', { name: 'Enter fullscreen' }),
      )
    }
    await leave(userEvent, canvasElement)
  },
})

/**
 * A playing video at rest hides the gear with the rest of the bar. Only the speaker stays.
 *
 * @summary the gear fades with the bar
 */
export const SettingsGearResting = meta.story({
  tags: HIDDEN,
  args: { ...withQuality, idle: true },
  render: (args) => <WithMenu args={args} ratio="16-9" width={588} />,
  play: async ({ canvas }) => {
    const gear = canvas.getByRole('button', { name: 'Settings' })
    await expect(getComputedStyle(gear.parentElement!.parentElement!).opacity).toBe('0')
    await expect(getComputedStyle(gear.parentElement!.parentElement!).pointerEvents).toBe('none')
  },
})

/**
 * The menu open on a desktop: Video quality first, then Playback speed, each with its value at
 * 70% and a 12px chevron. It is 208px wide, 60% black, with 4px corners, hanging off the top of
 * the gear and centered on it. The bar stays up while the menu is open, even at rest.
 *
 * @summary the settings menu open, with quality and speed
 */
export const SettingsMenu = meta.story({
  args: { ...withQuality, idle: true, quality: '720p', settingsOpen: true, speed: 1.5 },
  render: (args) => <WithMenu args={args} ratio="16-9" width={588} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { frame } = frameOf(canvasElement)
    const gear = canvas.getByRole('button', { name: 'Settings' })
    const menu = canvas.getByRole('menu', { name: 'Settings' })
    await expect(gear).toHaveAttribute('aria-expanded', 'true')
    await expect(canvasElement.querySelector('[data-faded]')).toHaveAttribute('data-faded', 'false')
    await expectPanel(menu, gear, frame)
    await expect(boxOf(menu).width).toBe(208)
    const rows = canvas.getAllByRole('menuitem')
    await expect(rows.map((row) => row.textContent)).toEqual([
      'Video quality720p',
      'Playback speed1.5x',
    ])
    for (const row of rows) {
      await expect(Math.abs(rect(row).height - 31.4)).toBeLessThan(0.6)
      const style = getComputedStyle(row)
      await expect(style.paddingTop).toBe('8px')
      await expect(style.paddingLeft).toBe('12px')
      await expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
      await expect(style.color).toBe(WHITE)
      const chevron = row.querySelector('svg')!
      await expect(boxOf(chevron)).toEqual({ width: 12, height: 12 })
      // The text starts 12px from the edge, the chevron ends 12px from it.
      await expect(Math.round(rect(row.firstElementChild!).left - rect(menu).left)).toBe(12)
      await expect(Math.round(rect(menu).right - rect(chevron).right)).toBe(12)
      await expect(getComputedStyle(row.querySelector('[class*="value"]')!).opacity).toBe('0.7')
    }
    await expect(rows[0]).toHaveAttribute('aria-haspopup', 'menu')
    await expect(canvas.queryByRole('menuitem', { name: /Autoplay|Transcript/ })).toBeNull()
    await leave(userEvent, canvasElement)
    await expectControlsLook(canvasElement, 'video-controls-settings-menu')
  },
})

/**
 * On a phone the menu has Playback speed only: Reddit leaves the quality choice out. The gear
 * keeps its place in the bar and the menu stays inside the 390px player.
 *
 * @summary the settings menu on a phone, speed only
 */
export const SettingsMenuPhone = meta.story({
  args: { ...speedOnly, settingsOpen: true, status: 'paused', currentTime: 0 },
  render: (args) => <WithMenu args={args} ratio="9-16" width={390} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { frame } = frameOf(canvasElement)
    const gear = canvas.getByRole('button', { name: 'Settings' })
    const menu = canvas.getByRole('menu', { name: 'Settings' })
    await expect(rect(frame).width).toBeLessThanOrEqual(390)
    await expectPanel(menu, gear, frame)
    await expect(canvas.getAllByRole('menuitem')).toHaveLength(1)
    await expect(canvas.getByRole('menuitem', { name: /Playback speed/ }).textContent).toBe(
      'Playback speed1x',
    )
    await expect(canvas.queryByRole('menuitem', { name: /Video quality/ })).toBeNull()
    // Reddit's rows are 31.4px apart, shorter than a 44px tap target: the rows match Reddit.
    await expect(rowPitch(menu)).toBeLessThan(44)
    await leave(userEvent, canvasElement)
    await expectControlsLook(canvasElement, 'video-controls-settings-menu-phone')
  },
})

/**
 * The Playback speed list: a back row with a 12px chevron, a 1px divider at half strength,
 * then 0.5x, 1x, 1.5x and 2x with a 12px column for the check mark. Choosing one applies it
 * and closes the menu.
 *
 * @summary the playback speed submenu
 */
export const SpeedMenu = meta.story({
  args: { ...withQuality, settingsOpen: true, speed: 1.5 },
  render: (args) => <WithMenu args={args} ratio="16-9" width={588} />,
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const { frame } = frameOf(canvasElement)
    const gear = canvas.getByRole('button', { name: 'Settings' })
    await userEvent.click(canvas.getByRole('menuitem', { name: /Playback speed/ }))
    const menu = canvas.getByRole('menu', { name: 'Playback speed' })
    await expectPanel(menu, gear, frame)
    const back = canvas.getByRole('menuitem', { name: 'Playback speed' })
    await expect(boxOf(back.querySelector('svg')!)).toEqual({ width: 12, height: 12 })
    await expect(getComputedStyle(back).justifyContent).toMatch(/start$/)
    const divider = menu.querySelector('hr')!
    await expect(rect(divider).height).toBe(1)
    await expect(getComputedStyle(divider).opacity).toBe('0.5')
    await expect(Math.round(rect(divider).width)).toBe(208 - 16)
    const options = canvas.getAllByRole('menuitemradio')
    await expect(options.map((option) => option.textContent)).toEqual(['0.5x', '1x', '1.5x', '2x'])
    await expect(options.map((option) => option.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ])
    // The check sits in a 12px column, 12px from the edge, so every label lines up.
    const labels = options.map((option) => rect(option.querySelector('[class*="option"]')!).left)
    await expect(new Set(labels.map(Math.round)).size).toBe(1)
    await expect(Math.round(labels[0]! - rect(menu).left)).toBe(12 + 12 + 4)
    const check = options[2]!.querySelector('svg')!
    await expect(boxOf(check)).toEqual({ width: 12, height: 12 })
    await expect(options[0]!.querySelector('svg')).toBeNull()
    await expect(document.activeElement).toBe(options[2])
    await leave(userEvent, canvasElement)
    await expectControlsLook(canvasElement, 'video-controls-speed-menu')
    await userEvent.click(options[3]!)
    await expect(args.onSpeedChange).toHaveBeenCalledWith(2)
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    await expect(gear).toHaveAttribute('aria-expanded', 'false')
    await leave(userEvent, canvasElement)
  },
})

/**
 * The Video quality list: Auto first, then what the stream offers, highest first. The chosen
 * one has the check. A quality that is no longer offered reads as Auto.
 *
 * @summary the video quality submenu
 */
export const QualityMenu = meta.story({
  args: { ...withQuality, quality: '720p', settingsOpen: true },
  render: (args) => <WithMenu args={args} ratio="16-9" width={588} />,
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const { frame } = frameOf(canvasElement)
    const gear = canvas.getByRole('button', { name: 'Settings' })
    await userEvent.click(canvas.getByRole('menuitem', { name: /Video quality/ }))
    const menu = canvas.getByRole('menu', { name: 'Video quality' })
    await expectPanel(menu, gear, frame)
    const options = canvas.getAllByRole('menuitemradio')
    await expect(options.map((option) => option.textContent)).toEqual([
      'Auto',
      '1080p',
      '720p',
      '480p',
      '360p',
    ])
    await expect(options.map((option) => option.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'true',
      'false',
      'false',
    ])
    await leave(userEvent, canvasElement)
    await expectControlsLook(canvasElement, 'video-controls-quality-menu')
    await userEvent.click(canvas.getByRole('menuitem', { name: 'Video quality' }))
    await expect(canvas.getByRole('menu', { name: 'Settings' })).toBeVisible()
    await expect(document.activeElement).toBe(
      canvas.getByRole('menuitem', { name: /Video quality/ }),
    )
    await userEvent.click(canvas.getByRole('menuitem', { name: /Video quality/ }))
    await userEvent.click(canvas.getByRole('menuitemradio', { name: 'Auto' }))
    await expect(args.onQualityChange).toHaveBeenCalledWith(null)
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    await leave(userEvent, canvasElement)
  },
})

/**
 * A small player: 220px wide and 124px tall. The menu keeps inside it, with the room above the
 * gear as its most height, and scrolls when a list is longer.
 *
 * @summary the menu in a narrow, short player
 */
export const SettingsMenuSmall = meta.story({
  tags: HIDDEN,
  args: { ...withQuality, currentTime: 0, settingsOpen: true, status: 'paused' },
  render: (args) => <WithMenu args={args} ratio="16-9" width={220} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { frame } = frameOf(canvasElement)
    const gear = canvas.getByRole('button', { name: 'Settings' })
    const menu = canvas.getByRole('menu', { name: 'Settings' })
    await expectPanel(menu, gear, frame)
    await expect(rect(menu).width).toBeLessThanOrEqual(rect(frame).width - 8)
    await userEvent.click(canvas.getByRole('menuitem', { name: /Video quality/ }))
    const list = canvas.getByRole('menu', { name: 'Video quality' })
    await expectPanel(list, gear, frame)
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    await expect(getComputedStyle(list).overflowY).toBe('auto')
    await leave(userEvent, canvasElement)
  },
})

/**
 * A press outside the menu closes it. A press on another control closes it and works that
 * control. What a click on the picture does is up to the owner.
 *
 * @summary the menu closes on a press outside it
 */
export const SettingsLightDismiss = meta.story({
  tags: HIDDEN,
  args: { ...withQuality, settingsOpen: true },
  render: (args) => <WithMenu args={args} ratio="16-9" width={588} />,
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    await expect(canvas.getByRole('menu')).toBeVisible()
    const picture = canvasElement.querySelector('img')!
    const clicked = fn()
    picture.addEventListener('click', clicked)
    await userEvent.click(picture)
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    // The press only closes it: what the click does is the owner's.
    await expect(clicked).toHaveBeenCalledTimes(1)
    await expect(args.onSettingsOpenChange).toHaveBeenLastCalledWith(false)
    await userEvent.click(canvas.getByRole('button', { name: 'Settings' }))
    await expect(canvas.getByRole('menu')).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Pause' }))
    await expect(args.onPlayToggle).toHaveBeenCalledTimes(1)
    await expect(canvas.queryByRole('menu')).toBeNull()
    picture.removeEventListener('click', clicked)
    await leave(userEvent, canvasElement)
  },
})

/**
 * The phone in landscape: a 358px wide, 201px tall player. The speed list, with its back row and
 * divider, fits whole, up to the player's top edge, with nothing to scroll.
 *
 * @summary the speed list fits a 358x201 player
 */
export const SettingsMenuLandscape = meta.story({
  tags: HIDDEN,
  args: { ...withQuality, currentTime: 0, settingsOpen: true, status: 'paused' },
  render: (args) => <WithMenu args={args} ratio="16-9" width={358} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { frame } = frameOf(canvasElement)
    const gear = canvas.getByRole('button', { name: 'Settings' })
    await userEvent.click(canvas.getByRole('menuitem', { name: /Playback speed/ }))
    const menu = canvas.getByRole('menu', { name: 'Playback speed' })
    await expectPanel(menu, gear, frame)
    await expect(rect(frame).width).toBeLessThanOrEqual(358)
    if (rect(frame).width === 358) await expect(Math.round(rect(frame).height)).toBe(201)
    await expect(menu.scrollHeight).toBeLessThanOrEqual(menu.clientHeight + 0.5)
    const last = canvas.getByRole('menuitemradio', { name: '2x' })
    await expect(rect(last).bottom).toBeLessThanOrEqual(rect(menu).bottom + 0.5)
    await leave(userEvent, canvasElement)
    await expectControlsLook(canvasElement, 'video-controls-settings-menu-landscape')
  },
})

/**
 * Safari focuses the nearest focusable box around a button that is pressed. A post page has
 * one, so focus landing on it must not close the menu.
 *
 * @summary the menu stays open inside a focusable box
 */
export const SettingsInFocusableBox = meta.story({
  tags: HIDDEN,
  args: withQuality,
  render: (args) => (
    <div data-box tabIndex={-1}>
      <WithMenu args={args} ratio="16-9" width={588} />
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Settings' }))
    const menu = await canvas.findByRole('menu')
    canvasElement.querySelector<HTMLElement>('[data-box]')!.focus()
    await new Promise((resolve) => setTimeout(resolve, 100))
    await expect(menu).toBeVisible()
    await userEvent.click(canvas.getByRole('menuitem', { name: /Playback speed/ }))
    await expect(canvas.getByRole('menu', { name: 'Playback speed' })).toBeVisible()
    await leave(userEvent, canvasElement)
  },
})

/**
 * A scrolling list in a 220px wide player: Chrome makes a scroll container a tab stop when it
 * has nothing focusable inside, so a real Tab must still leave the menu and close it, not come
 * back to the list. It needs a real key press, so it runs only where one can be sent.
 *
 * @summary Tab leaves a scrolling quality list
 */
export const SettingsTabScrolling = meta.story({
  tags: HIDDEN,
  args: { ...withQuality, currentTime: 0, status: 'paused' },
  render: (args) => <WithMenu args={args} ratio="16-9" width={220} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const gear = canvas.getByRole('button', { name: 'Settings' })
    gear.focus()
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.click(await canvas.findByRole('menuitem', { name: /Video quality/ }))
    const list = canvas.getByRole('menu', { name: 'Video quality' })
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    // The arrow keys scroll the focused row into view.
    await userEvent.keyboard('{End}')
    const last = canvas.getAllByRole('menuitemradio').at(-1)!
    await expect(document.activeElement).toBe(last)
    await waitFor(() => expect(rect(last).bottom).toBeLessThanOrEqual(rect(list).bottom + 1))
    // Safari's Tab skips buttons, so where it leaves the player is the browser's to say.
    if ((await pressKey('Tab')) && navigator.userAgent.includes('Chrome/')) {
      await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
      await expect(document.activeElement).toBe(
        canvas.getByRole('button', { name: 'Enter fullscreen' }),
      )
    }
    await leave(userEvent, canvasElement)
  },
})

/**
 * A video over an hour long reads its hours, in the time shown and in what a screen reader says.

 */
export const HoursLong = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { currentTime: 3725, duration: 7322, status: 'paused' },
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelector('[class*="time"]')).toHaveTextContent(
      '1:02:05 / 2:02:02',
    )
    await expect(canvas.getByRole('slider', { name: 'Seek' })).toHaveAttribute(
      'aria-valuetext',
      '1 hour 2 minutes 5 seconds of 2 hours 2 minutes 2 seconds',
    )
  },
})

/**
 * In fullscreen the last button leaves it again.

 */
export const InFullscreen = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { fullscreen: true },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.queryByRole('button', { name: 'Enter fullscreen' })).toBeNull()
    await userEvent.click(canvas.getByRole('button', { name: 'Exit fullscreen' }))
    await expect(args.onFullscreenToggle).toHaveBeenCalledTimes(1)
  },
})

function previewOf(canvasElement: HTMLElement) {
  return canvasElement.querySelector<HTMLElement>('[data-preview]')!
}

const mouse = { button: 0, pointerType: 'mouse' }
const finger = { button: 0, pointerType: 'touch' }

// A phone hides the time with CSS, so these read whether it is asked for.
/** The mouse over the progress bar shows the time it points at, and a drag keeps it past the bar's ends. */
export const SeekPointer = meta.story({
  name: 'Pointing and dragging on the progress bar',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { onSeekDrag: fn() },
  play: async ({ args, canvas, canvasElement }) => {
    const seek = canvas.getByRole('slider', { name: 'Seek' })
    const preview = previewOf(canvasElement)
    const bar = seek.getBoundingClientRect()
    const at = (share: number) => ({
      ...mouse,
      clientX: bar.left + bar.width * share,
      clientY: bar.top + bar.height / 2,
    })
    await expect(preview).toHaveAttribute('hidden')

    await fireEvent.pointerOver(seek, at(0.5))
    await expect(preview).not.toHaveAttribute('hidden')
    await expect(preview).toHaveTextContent(/^0:0[89]$/)
    await fireEvent.pointerMove(seek, at(1))
    await expect(preview).toHaveTextContent('0:17')
    await fireEvent.pointerOut(seek, at(1))
    await expect(preview).toHaveAttribute('hidden')

    // A right click opens the browser's menu, and a control click is one on a Mac.
    await fireEvent.pointerDown(seek, { ...at(0.5), button: 2 })
    await fireEvent.pointerDown(seek, { ...at(0.5), ctrlKey: true })
    await expect(args.onSeekDrag).not.toHaveBeenCalled()

    await fireEvent.pointerDown(seek, at(0.5))
    await expect(args.onSeekDrag).toHaveBeenLastCalledWith(true)
    await fireEvent.pointerOut(seek, at(0.5))
    await expect(preview).not.toHaveAttribute('hidden')
    await fireEvent.pointerMove(document.body, { ...at(0), clientX: bar.left - 50 })
    await expect(preview).toHaveTextContent('0:00')
    // Let go away from the bar: the time goes.
    await fireEvent.pointerUp(document.body, { ...mouse, clientX: 0, clientY: 0 })
    await waitFor(() => expect(preview).toHaveAttribute('hidden'))

    // Let go on the bar: the time stays under the pointer.
    await fireEvent.pointerDown(seek, at(0.5))
    await fireEvent.pointerUp(seek, at(0.5))
    await expect(args.onSeekDrag).toHaveBeenLastCalledWith(false)
    await expect(preview).not.toHaveAttribute('hidden')
    await fireEvent.pointerOut(seek, at(0.5))
    await fireEvent.pointerDown(seek, at(0.5))
    await fireEvent.pointerCancel(seek, at(0.5))
    await expect(args.onSeekDrag).toHaveBeenLastCalledWith(false)
    await waitFor(() => expect(preview).toHaveAttribute('hidden'))

    // A finger seeks with no time bubble.
    await fireEvent.pointerOver(seek, { ...at(0.5), ...finger })
    await fireEvent.pointerDown(seek, { ...at(0.5), ...finger })
    await fireEvent.pointerMove(seek, { ...at(0.6), ...finger })
    await expect(args.onSeekDrag).toHaveBeenLastCalledWith(true)
    await fireEvent.pointerUp(seek, { ...at(0.6), ...finger })
    await fireEvent.pointerOut(seek, { ...at(0.6), ...finger })
    await expect(preview).toHaveAttribute('hidden')

    await fireEvent.input(seek, { target: { value: '8.5' } })
    await expect(args.onSeek).toHaveBeenLastCalledWith(8.5)
  },
})

/** Before the clip's length is known the progress bar is off, and shows no time. */
export const LengthUnknown = meta.story({
  name: 'Length not known yet',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { currentTime: 0, duration: 0, status: 'paused' },
  play: async ({ canvas, canvasElement }) => {
    const seek = canvas.getByRole('slider', { name: 'Seek' })
    await expect(seek).toBeDisabled()
    await expect(seek).toHaveAttribute('aria-valuetext', '0 seconds of 0 seconds')
    await fireEvent.pointerMove(seek, { ...mouse, clientX: 100 })
    await expect(previewOf(canvasElement)).not.toBeVisible()
  },
})

/** The speaker's pop-up opens for a mouse, and its slider takes arrows, a drag and a new value. */
export const VolumeInput = meta.story({
  name: 'Volume with the pointer and keys',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { onBarHoverChange: fn(), onVolumeDrag: fn(), onVolumeOpenChange: fn(), volumeOpen: true },
  play: async ({ args, canvas, canvasElement }) => {
    const slider = canvas.getByRole('slider', { name: 'Volume' })
    const speaker = canvas.getByRole('button', { name: 'Mute' })
    const bar = canvas.getByRole('button', { name: 'Pause' }).parentElement!.parentElement!

    await fireEvent.pointerOver(speaker, mouse)
    await expect(args.onVolumeOpenChange).toHaveBeenLastCalledWith(true)
    await expect(args.onBarHoverChange).toHaveBeenLastCalledWith(true)
    await fireEvent.pointerMove(speaker, mouse)
    await fireEvent.pointerOut(speaker, mouse)
    await expect(args.onVolumeOpenChange).toHaveBeenLastCalledWith(false)
    await expect(args.onBarHoverChange).toHaveBeenLastCalledWith(false)

    // A finger hovers over nothing.
    await fireEvent.pointerOver(speaker, finger)
    await fireEvent.pointerMove(speaker, finger)
    await fireEvent.pointerOut(bar, finger)
    await expect(args.onVolumeOpenChange).toHaveBeenCalledTimes(2)

    await fireEvent.pointerDown(slider, { ...mouse, button: 2 })
    await expect(args.onVolumeDrag).not.toHaveBeenCalled()
    await fireEvent.pointerDown(slider, mouse)
    await expect(args.onVolumeDrag).toHaveBeenLastCalledWith(true)
    await fireEvent.pointerUp(slider, mouse)
    await expect(args.onVolumeDrag).toHaveBeenLastCalledWith(false)
    await fireEvent.pointerDown(slider, mouse)
    await fireEvent.pointerCancel(slider, mouse)
    await expect(args.onVolumeDrag).toHaveBeenLastCalledWith(false)

    // The slider sits at 0.5 for a volume of a quarter, and a step is a tenth of its length.
    await fireEvent.keyDown(slider, { key: 'ArrowUp' })
    await expect(args.onVolumeChange).toHaveBeenLastCalledWith(0.36)
    await fireEvent.keyDown(slider, { key: 'ArrowLeft' })
    await expect(args.onVolumeChange).toHaveBeenLastCalledWith(0.16)
    await fireEvent.keyDown(slider, { key: 'a' })
    await expect(args.onVolumeChange).toHaveBeenCalledTimes(2)
    await fireEvent.input(slider, { target: { value: '1' } })
    await expect(args.onVolumeChange).toHaveBeenLastCalledWith(1)
    await expect(canvasElement.querySelector('[data-open]')).toHaveAttribute('data-open', 'true')
  },
})

/** The menu under a changing clip: its rows are taken away while it is open. */
function ChangingRows({ args }: { args: ControlsProps }) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<'all' | 'speed' | 'none'>('all')
  return (
    <>
      <p>
        <button onClick={() => setRows('speed')} type="button">
          Drop qualities
        </button>
        <button onClick={() => setRows('none')} type="button">
          Drop every row
        </button>
      </p>
      <VideoFrame ratio="16-9" width={588}>
        <Still ratio="16-9" />
        <VideoControls
          {...args}
          onQualityChange={args.onQualityChange}
          onSettingsOpenChange={setOpen}
          onSpeedChange={rows === 'none' ? undefined : args.onSpeedChange}
          qualities={rows === 'all' ? QUALITIES : undefined}
          settingsOpen={open}
        />
      </VideoFrame>
    </>
  )
}

/**
 * ArrowUp on the gear enters the menu at its last row, the gear closes it again, and a quality
 * list or a whole menu that goes away leaves focus on something that is still there.
 */
export const SettingsRowsGo = meta.story({
  name: 'Settings menu loses its rows',
  tags: ['!dev', '!autodocs', '!manifest'],
  args: withQuality,
  render: (args) => <ChangingRows args={args} />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const gear = canvas.getByRole('button', { name: 'Settings' })
    const row = (name: RegExp) => canvas.getByRole('menuitem', { name })
    gear.focus()
    await userEvent.keyboard('{ArrowUp}')
    await waitFor(() => expect(document.activeElement).toBe(row(/Playback speed/)))
    // With the menu already open, the arrows on the gear go into it.
    gear.focus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(document.activeElement).toBe(row(/Video quality/))
    gear.focus()
    await userEvent.keyboard('{ArrowUp}')
    await expect(document.activeElement).toBe(row(/Playback speed/))
    await userEvent.keyboard('{ArrowUp}')
    await expect(document.activeElement).toBe(row(/Video quality/))
    await userEvent.keyboard('a')
    await expect(document.activeElement).toBe(row(/Video quality/))
    await userEvent.click(gear)
    await expect(canvas.queryByRole('menu')).toBeNull()

    await userEvent.click(gear)
    await userEvent.click(row(/Video quality/))
    // `click()` moves no focus and makes no press, so the menu stays open.
    ;(document.activeElement as HTMLElement | null)?.blur()
    canvas.getByRole('button', { name: 'Drop qualities' }).click()
    await canvas.findByRole('menu', { name: 'Settings' })
    await waitFor(() => expect(document.activeElement).toBe(row(/Playback speed/)))
    ;(document.activeElement as HTMLElement | null)?.blur()
    canvas.getByRole('button', { name: 'Drop every row' }).click()
    await waitFor(() => expect(canvas.queryByRole('button', { name: 'Settings' })).toBeNull())
    await expect(canvas.queryByRole('menu')).toBeNull()
    await expect(document.activeElement).toBe(
      canvas.getByRole('button', { name: 'Enter fullscreen' }),
    )
    await leave(userEvent, canvasElement)
  },
})
