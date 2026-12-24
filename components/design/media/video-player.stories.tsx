import { Activity, useRef, useState } from 'react'
import { expect, fireEvent, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { lazyPart, useLazyPart } from '@/components/design/media/lazy-part'
import { VideoError } from '@/components/design/media/video-chrome'
import { loadVideoControls, VideoPlayer } from '@/components/design/media/video-player'
import { PostCard } from '@/components/design/post/post-card'
import { VotePost } from '@/components/design/post/vote'
import { pressKey, pressKeys, atRest, clickAt } from '@/components/design/story/play'
import { sampleAvatar, sampleVideo, type RatioKey } from '@/components/design/story/sample-media'
import { Still, VideoFrame } from '@/components/design/story/video-frame'
import { Action } from '@/components/design/ui/action'

/**
 * A sample clip with its poster, as a post's player gets them. It starts
 * muted, as a feed video does, so the browser lets the stories play it without a real click.
 */
function Clip({ loop, ratio }: { loop?: boolean; ratio: RatioKey }) {
  const { poster, src } = sampleVideo(ratio)
  return (
    <VideoPlayer initialMuted label="Sample clip" loop={loop} poster={poster}>
      <source src={src} type="video/webm" />
    </VideoPlayer>
  )
}

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Organisms/Video player',
  component: VideoPlayer,
  // The controls load apart from the player; a story reads them from its first frame.
  loaders: [async () => ({ controls: await loadVideoControls() })],
  args: { label: 'Sample clip' },
  tags: ['webkit'],
})

function parts(canvasElement: HTMLElement) {
  return {
    frame: canvasElement.querySelector<HTMLElement>('[data-frame]')!,
    root: canvasElement.querySelector<HTMLElement>('[data-faded]')!,
    video: canvasElement.querySelector('video')!,
  }
}

/** Waits for the clip's length, so seeking and the time have something to work with. */
async function loaded(video: HTMLVideoElement) {
  await waitFor(() => expect(video.readyState).toBeGreaterThan(0), { timeout: 8000 })
}

// WebKit on Linux never takes a looping video back to the start.
function clipsLoop() {
  return !(navigator.platform.startsWith('Linux') && !navigator.userAgent.includes('Chrome/'))
}

/**
 * The frozen waterfall, a tall clip, at feed width. It loops. The big button starts it, the bar
 * fades after 1.5 seconds without a move, a click on the picture pauses and plays, the arrow
 * keys seek, and the speaker mutes.
 *
 * @summary a working player on the tall waterfall clip at feed width
 */
export const Waterfall = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="9-16" width={588}>
      <Clip loop ratio="9-16" />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { root, video } = parts(canvasElement)
    await loaded(video)
    await expect(root.querySelector('button')).toHaveAccessibleName('Play')
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    await expect(canvas.queryByRole('button', { name: 'Play' })).toBeNull()
    // The synthetic click leaves the button with keyboard-style focus, which keeps the bar up. A
    // real mouse click doesn't, so let go of it as one would.
    ;(document.activeElement as HTMLElement | null)?.blur()

    // After 1.5 seconds without a move only the speaker is left.
    await waitFor(() => expect(root).toHaveAttribute('data-faded', 'true'), { timeout: 4000 })
    const pause = canvas.getByRole('button', { name: 'Pause' })
    await atRest(pause.parentElement!)
    await waitFor(() => expect(getComputedStyle(pause.parentElement!).opacity).toBe('0'))
    await expect(canvas.getByRole('button', { name: 'Unmute' })).toBeVisible()
    // A move brings the bar back.
    await userEvent.hover(video)
    await waitFor(() => expect(root).toHaveAttribute('data-faded', 'false'))
    await atRest(pause.parentElement!)
    await waitFor(() => expect(getComputedStyle(pause.parentElement!).opacity).toBe('1'))

    // A click on the picture pauses, and another plays. The bar stays up while paused.
    await userEvent.click(video)
    await waitFor(() => expect(video.paused).toBe(true))
    await expect(canvas.getByRole('button', { name: 'Play' })).toBeVisible()
    await userEvent.click(video)
    await waitFor(() => expect(video.paused).toBe(false))
    await waitFor(() => expect(root).toHaveAttribute('data-faded', 'false'))
    // `userEvent` keeps the `pointer-events: none` it read while the bar was faded.
    canvas.getByRole('button', { name: 'Pause' }).click()
    await waitFor(() => expect(video.paused).toBe(true))
    await expect(root).toHaveAttribute('data-faded', 'false')

    // The arrow keys move the progress bar.
    const seek = canvas.getByRole('slider', { name: 'Seek' })
    const before = video.currentTime
    seek.focus()
    // The browser's own arrow-key step needs a real key press, which only the Vitest browser sends.
    if (await pressKey('ArrowRight')) {
      await waitFor(() => expect(video.currentTime).toBeGreaterThan(before))
      await expect(seek.getAttribute('aria-valuetext')).toMatch(/seconds? of 3 seconds/)
    }

    // The speaker mutes and unmutes, and does not touch playback.
    await userEvent.click(canvas.getByRole('button', { name: 'Unmute' }))
    await waitFor(() => expect(video.muted).toBe(false))
    await expect(video.paused).toBe(true)
    await userEvent.click(canvas.getByRole('button', { name: 'Mute' }))
    await waitFor(() => expect(video.muted).toBe(true))
  },
})

/**
 * The bumblebee clip, a wide one, at feed width. It plays to the end and then offers Replay,
 * which starts it again from the start.
 *
 * @summary a working player on the wide bee clip, ending in a replay button
 */
export const Bee = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <Clip ratio="16-9" />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    // Seek once the clip is moving, so the seek never races the first frames loading.
    await waitFor(() => expect(video.currentTime).toBeGreaterThan(0), { timeout: 5000 })
    video.currentTime = Math.max(0, video.duration - 0.3)
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Replay' })).toBeVisible(), {
      timeout: 6000,
    })
    await expect(video.ended).toBe(true)
    await userEvent.click(canvas.getByRole('button', { name: 'Replay' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    await expect(video.ended).toBe(false)
  },
})

/**
 * On a phone a tap on the picture pauses a playing video, and a tap on the speaker only
 * changes the sound. The player is 358px wide, so the duration is dropped and the bar stays.
 *
 * @summary a phone-width player: a tap pauses, the speaker only mutes
 */
export const Phone = meta.story({
  tags: HIDDEN,
  render: () => (
    <VideoFrame ratio="4-3" width={358}>
      <Clip loop ratio="4-3" />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { frame, video } = parts(canvasElement)
    await expect(frame.getBoundingClientRect().width).toBeLessThanOrEqual(358)
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    await userEvent.click(video)
    await waitFor(() => expect(video.paused).toBe(true))
    await expect(canvas.getByRole('button', { name: 'Play' })).toBeVisible()
    // The speaker changes the sound and nothing else.
    await userEvent.click(canvas.getByRole('button', { name: 'Unmute' }))
    await waitFor(() => expect(video.muted).toBe(false))
    await expect(video.paused).toBe(true)
    await expect(canvas.getByRole('slider', { name: 'Seek' })).toBeVisible()
    const duration = canvasElement.querySelector<HTMLElement>('[class*="duration"]')!
    await expect(getComputedStyle(duration).display).toBe('none')
    // Leave the pointer off the bar, as the story's reader finds it.
    await userEvent.unhover(canvas.getByRole('button', { name: 'Mute' }))
  },
})

const slots = {
  more: <Action aria-label="More" icon="more" place="comment" />,
  save: <Action aria-label="Save" icon="saved" label="Save" place="post" />,
  share: <Action icon="share" label="Share" place="post" />,
  vote: <VotePost count="1.2K" score={1204} vote="none" />,
}

/**
 * The player in a post card's player slot. It fills the media box above the card's link, so
 * playing and pausing never open the post.
 *
 * @summary the player inside a post card
 */
export const InPostCard = meta.story({
  tags: HIDDEN,
  render: () => (
    <PostCard
      {...slots}
      commentCount="84"
      commentLabel="84 comments"
      community={{ href: '/r/Bumblebees', name: 'Bumblebees', src: sampleAvatar(1) }}
      dateTime="2026-12-15T12:00:00.000Z"
      href="/r/Bumblebees/comments/abc123/bumblebee_flowers"
      kind="video"
      postId="abc123"
      time="3 hr. ago"
      title="Bumblebee working the flowers"
      video={{
        blurred: sampleVideo('16-9').blurred,
        height: 9,
        player: <Clip loop ratio="16-9" />,
        width: 16,
      }}
    />
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    const url = location.href
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    await userEvent.click(video)
    await waitFor(() => expect(video.paused).toBe(true))
    await expect(location.href).toBe(url)
    await expect(canvas.getByRole('button', { name: 'Play' })).toBeVisible()
  },
})

/** The clip with a quality choice that it keeps, as an island that owns the stream would. */
function QualityClip() {
  const [quality, setQuality] = useState<string | null>(null)
  const { poster, src } = sampleVideo('16-9')
  return (
    <VideoPlayer
      initialMuted
      label="Sample clip"
      loop
      onQualityChange={setQuality}
      poster={poster}
      qualities={['480p', '1080p', '720p']}
      quality={quality}
    >
      <source src={src} type="video/webm" />
    </VideoPlayer>
  )
}

/**
 * The settings menu on a real clip. Playback speed changes how fast the clip plays and is kept
 * when it loops. Video quality is data in and a choice out, and is left out on a touch screen
 * with no mouse. The bar stays up while the menu is open, a press on the picture closes the menu
 * without pausing, and Escape closes it and returns focus to the gear.
 *
 * @summary a working player with the settings menu
 */
export const Settings = meta.story({
  tags: HIDDEN,
  args: { label: 'Sample clip' },
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <QualityClip />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { root, video } = parts(canvasElement)
    const touchOnly = matchMedia('(any-hover: none) and (any-pointer: coarse)').matches
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    ;(document.activeElement as HTMLElement | null)?.blur()
    await userEvent.hover(video)
    await waitFor(() => expect(root).toHaveAttribute('data-faded', 'false'))

    // `userEvent` keeps the `pointer-events: none` it read while the bar was faded.
    const gear = canvas.getByRole('button', { name: 'Settings' })
    gear.click()
    const menu = await canvas.findByRole('menu', { name: 'Settings' })
    await expect(canvas.queryByRole('menuitem', { name: /Video quality/ }) === null).toBe(touchOnly)
    // The bar does not fade while the menu is open.
    await new Promise((resolve) => setTimeout(resolve, 2000))
    await expect(root).toHaveAttribute('data-faded', 'false')
    await expect(menu).toBeVisible()

    // A speed applies to the clip, and survives a loop back to the start.
    await userEvent.click(canvas.getByRole('menuitem', { name: /Playback speed/ }))
    await userEvent.click(canvas.getByRole('menuitemradio', { name: '2x' }))
    await waitFor(() => expect(video.playbackRate).toBe(2))
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    await expect(document.activeElement).toBe(gear)
    if (clipsLoop()) {
      video.currentTime = Math.max(0, video.duration - 0.2)
      await waitFor(() => expect(video.currentTime).toBeLessThan(1), { timeout: 6000 })
    }
    await expect(video.playbackRate).toBe(2)

    if (!touchOnly) {
      gear.click()
      await userEvent.click(await canvas.findByRole('menuitem', { name: /Video quality/ }))
      await userEvent.click(canvas.getByRole('menuitemradio', { name: '480p' }))
      await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
      gear.click()
      await expect(
        (await canvas.findByRole('menuitem', { name: /Video quality/ })).textContent,
      ).toContain('480p')
    } else {
      gear.click()
    }

    // A press on the picture closes the menu and leaves the clip playing.
    await canvas.findByRole('menu')
    await userEvent.click(video)
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    await expect(video.paused).toBe(false)

    // Escape closes it and returns to the gear.
    gear.click()
    await canvas.findByRole('menu')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    await expect(document.activeElement).toBe(gear)
    await userEvent.unhover(video)
    await userEvent.unhover(gear)

    // The story rests on the settings menu it is named for.
    gear.click()
    await canvas.findByRole('menu')
  },
})

/**
 * Choosing a speed with the mouse takes the menu from under the pointer. The bar must still
 * fade 1.5 seconds later, though the pointer never left it.
 *
 * @summary the controls fade after a speed is picked with the mouse
 */
export const SettingsFade = meta.story({
  tags: HIDDEN,
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <QualityClip />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { root, video } = parts(canvasElement)
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    ;(document.activeElement as HTMLElement | null)?.blur()
    await userEvent.hover(video)
    await waitFor(() => expect(root).toHaveAttribute('data-faded', 'false'))
    canvas.getByRole('button', { name: 'Settings' }).click()
    await userEvent.click(await canvas.findByRole('menuitem', { name: /Playback speed/ }))
    await userEvent.click(canvas.getByRole('menuitemradio', { name: '1.5x' }))
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    await waitFor(() => expect(root).toHaveAttribute('data-faded', 'true'), { timeout: 4000 })
    await userEvent.unhover(video)
  },
})

/**
 * A reload resets the clip to its default speed, which the player keeps equal to the chosen one,
 * so the speed survives it. A speed an owner sets on the element, before or after a reload, is
 * taken as the new choice.
 *
 * @summary the speed survives a reload, and follows the owner
 */
export const SettingsSpeedReload = meta.story({
  tags: HIDDEN,
  render: () => {
    const { poster, src } = sampleVideo('16-9')
    return (
      <VideoFrame maxHeight={540} ratio="16-9" width={588}>
        <VideoPlayer initialMuted label="Sample clip" poster={poster} preload="none">
          <source src={src} type="video/webm" />
        </VideoPlayer>
      </VideoFrame>
    )
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    canvas.getByRole('button', { name: 'Play' }).focus()
    // `preload="none"`: the owner sets a speed while nothing has loaded yet.
    video.playbackRate = 1.5
    await waitFor(() => expect(video.defaultPlaybackRate).toBe(1.5))
    video.load()
    await new Promise((resolve) => setTimeout(resolve, 300))
    await expect(video.playbackRate).toBe(1.5)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    await expect(video.playbackRate).toBe(1.5)
    canvas.getByRole('button', { name: 'Settings' }).click()
    await expect(
      (await canvas.findByRole('menuitem', { name: /Playback speed/ })).textContent,
    ).toContain('1.5x')
    // The reader's choice survives a reload.
    await userEvent.click(canvas.getByRole('menuitem', { name: /Playback speed/ }))
    await userEvent.click(canvas.getByRole('menuitemradio', { name: '2x' }))
    video.load()
    await new Promise((resolve) => setTimeout(resolve, 300))
    await expect(video.playbackRate).toBe(2)
    await expect(video.defaultPlaybackRate).toBe(2)
    // A speed set right after a source swap is the owner's, not undone by the reload's events.
    video.load()
    video.playbackRate = 1.5
    await new Promise((resolve) => setTimeout(resolve, 300))
    await expect(video.playbackRate).toBe(1.5)
    canvas.getByRole('button', { name: 'Settings' }).click()
    await expect(
      (await canvas.findByRole('menuitem', { name: /Playback speed/ })).textContent,
    ).toContain('1.5x')
    video.pause()
    await userEvent.unhover(video)
  },
})

const GONE = 'This video is no longer available.'
const BROKEN = 'This video cannot be played.'

/** The black message over a player: white 14px text, centered, covering the whole box. */
async function expectErrorLook(canvasElement: HTMLElement, text: string) {
  const { frame } = parts(canvasElement)
  const message = canvasElement.querySelector<HTMLElement>('[data-error]')!
  await expect(message).toHaveTextContent(text)
  const style = getComputedStyle(message)
  await expect(style.backgroundColor).toBe('rgb(0, 0, 0)')
  await expect(style.color).toBe('rgb(255, 255, 255)')
  await expect(style.fontSize).toBe('14px')
  await expect(style.display).toBe('flex')
  await expect(style.alignItems).toBe('center')
  await expect(style.justifyContent).toBe('center')
  await expect(message.getBoundingClientRect().toJSON()).toEqual(
    frame.getBoundingClientRect().toJSON(),
  )
  return message
}

/**
 * The message for a connection that dropped, over a still picture. It is a black box over the
 * whole player with white 14px text in the middle.
 *
 * @summary the error message for a video that is no longer available
 */
export const ErrorNoLongerAvailable = meta.story({
  render: () => (
    <VideoFrame ratio="16-9" width={588}>
      <Still ratio="16-9" />
      <VideoError failure="network" />
    </VideoFrame>
  ),
  play: async ({ canvasElement }) => {
    await expectErrorLook(canvasElement, GONE)
  },
})

/**
 * The message for a file the browser can't play, over a still picture.
 *
 * @summary the error message for a video that cannot be played
 */
export const ErrorCannotBePlayed = meta.story({
  tags: HIDDEN,
  render: () => (
    <VideoFrame ratio="16-9" width={588}>
      <Still ratio="16-9" />
      <VideoError failure="unplayable" />
    </VideoFrame>
  ),
  play: async ({ canvasElement }) => {
    await expectErrorLook(canvasElement, BROKEN)
  },
})

/**
 * A clip whose only source is a missing file. The error arrives on the `<source>`, not the video,
 * and still covers the player, with no controls left.
 *
 * @summary a missing video file shows the message and takes the controls away
 */
export const ErrorBrokenFile = meta.story({
  tags: HIDDEN,
  render: () => (
    <VideoFrame ratio="16-9" width={588}>
      <VideoPlayer label="Broken clip" poster={sampleVideo('16-9').poster}>
        <source src={`${sampleVideo('16-9').src}.missing`} type="video/webm" />
      </VideoPlayer>
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { video } = parts(canvasElement)
    await waitFor(() => expect(canvasElement.querySelector('[data-error]')).toBeVisible(), {
      timeout: 8000,
    })
    // No one started this clip, so the message takes no live role and interrupts no one.
    await expect(canvas.queryByRole('alert')).toBeNull()
    await expectErrorLook(canvasElement, BROKEN)
    await expect(canvas.queryByRole('button')).toBeNull()
    await expect(canvas.queryByRole('slider')).toBeNull()
    await expect(video.paused).toBe(true)
  },
})

/** A player whose file is missing, with buttons outside it that hide, show and replace it. */
function MissingClip() {
  const [mode, setMode] = useState<'hidden' | 'visible'>('visible')
  const [src, setSrc] = useState(`${sampleVideo('16-9').src}.missing`)
  return (
    <>
      <p>
        <button onClick={() => setMode('hidden')} type="button">
          Hide
        </button>
        <button onClick={() => setMode('visible')} type="button">
          Show
        </button>
        <button onClick={() => setSrc(sampleVideo('16-9').src)} type="button">
          Change source
        </button>
      </p>
      <VideoFrame ratio="16-9" width={588}>
        <Activity mode={mode}>
          <VideoPlayer label="Broken clip" src={src} />
        </Activity>
      </VideoFrame>
    </>
  )
}

/**
 * The message has focus, then the page is hidden and shown, and the source changes. The player
 * takes the focus only if the message still had it when it left: a browser that dropped the focus
 * on hide leaves it outside the player.
 *
 * @summary the message does not take focus back after a hide, a show and a new source
 */
export const ErrorFocusStaysOutside = meta.story({
  tags: HIDDEN,
  render: () => <MissingClip />,
  play: async ({ canvas, canvasElement }) => {
    const { frame } = parts(canvasElement)
    await waitFor(() => expect(canvasElement.querySelector('[data-error]')).toBeVisible(), {
      timeout: 8000,
    })
    canvasElement.querySelector<HTMLElement>('[data-error]')!.focus()
    await expect(document.activeElement).toBe(canvasElement.querySelector('[data-error]'))
    // `click()` leaves the focus where it is, so the message still has it as the page hides.
    canvas.getByRole('button', { name: 'Hide' }).click()
    const player = canvasElement.querySelector<HTMLElement>('[role="group"]')!
    await waitFor(() => expect(player).not.toBeVisible())
    canvas.getByRole('button', { name: 'Show' }).click()
    await waitFor(() => expect(player).toBeVisible())
    // Chromium drops the focus of a hidden page; WebKit keeps it on the message.
    const kept = document.activeElement === canvasElement.querySelector('[data-error]')
    canvas.getByRole('button', { name: 'Change source' }).click()
    await waitFor(() => expect(canvasElement.querySelector('[data-error]')).toBeNull(), {
      timeout: 8000,
    })
    await expect(frame.contains(document.activeElement)).toBe(kept)
  },
})

/**
 * The connection drops while a clip plays. The player reloads it and carries on from the same
 * place, with the controls up and no message.
 *
 * @summary a dropped connection recovers by reloading, with no message
 */
export const NetworkDropRecovers = meta.story({
  tags: HIDDEN,
  render: () => (
    <VideoFrame ratio="16-9" width={588}>
      <Clip loop ratio="16-9" />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.currentTime).toBeGreaterThan(0.3), { timeout: 5000 })
    const before = video.currentTime
    // The recovery must reload the source, and put the position back as soon as the length is known.
    let loads = 0
    const reload = video.load.bind(video)
    video.load = () => {
      loads += 1
      reload()
    }
    let restored = -1
    video.addEventListener('loadedmetadata', () => (restored = video.currentTime), { once: true })
    Object.defineProperty(video, 'error', { configurable: true, value: { code: 2 } })
    video.dispatchEvent(new Event('error'))
    Reflect.deleteProperty(video, 'error')
    await expect(canvasElement.querySelector('[data-error]')).toBeNull()
    await expect(canvas.getByRole('slider', { name: 'Seek' })).toBeVisible()
    await waitFor(() => expect(loads).toBe(1), { timeout: 8000 })
    await waitFor(() => expect(restored).toBeGreaterThanOrEqual(before - 0.1), { timeout: 8000 })
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 8000 })
    await waitFor(() => expect(video.currentTime).toBeGreaterThanOrEqual(before - 0.1))
    await expect(canvasElement.querySelector('[data-error]')).toBeNull()
    video.pause()
  },
})

/** The spinner, which is in the player only while it has been asked to play and cannot yet. */
function spinnerOf(canvasElement: HTMLElement) {
  return canvasElement.querySelector<HTMLElement>('[data-loading]')
}

/** A player with no file to load, started the way a viewer does: the browser waits for a source. */
async function startWithoutSource(
  canvas: { getByRole: (role: 'button', options: { name: string }) => HTMLElement },
  canvasElement: HTMLElement,
  userEvent: { click: (element: Element) => Promise<void> },
) {
  const { video } = parts(canvasElement)
  await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
  await waitFor(() => expect(spinnerOf(canvasElement)).toBeVisible(), { timeout: 5000 })
  await expect(video.readyState).toBeLessThan(3)
  await expect(video.paused).toBe(false)
  return video
}

async function expectSpinnerLook(canvasElement: HTMLElement) {
  const player = canvasElement.querySelector<HTMLElement>('[role="group"]')!
  const layer = spinnerOf(canvasElement)!
  const style = getComputedStyle(layer)
  await expect(style.opacity).toBe('0.9')
  await expect(style.pointerEvents).toBe('none')
  await expect(style.display).toBe('flex')
  await expect(layer.getBoundingClientRect().toJSON()).toEqual(
    player.getBoundingClientRect().toJSON(),
  )
  const svg = layer.querySelector('svg')!
  await expect(svg).toHaveAttribute('aria-hidden', 'true')
  // The laid-out size: the box around a turning square is wider than the square.
  await expect(getComputedStyle(svg).width).toBe('64px')
  await expect(getComputedStyle(svg).height).toBe('64px')
  await expect(getComputedStyle(svg).animationDuration).toMatch(/^(1|6)s$/)
  await expect(getComputedStyle(svg).animationIterationCount).toBe('infinite')
  // The layer takes no click: the point under its middle belongs to the picture.
  const box = layer.getBoundingClientRect()
  const top = document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2)
  await expect(top.includes(layer)).toBe(false)
}

/** Waits for the bar to fade from over a clip that is still loading. */
async function expectBarFades(canvasElement: HTMLElement) {
  const { root } = parts(canvasElement)
  ;(document.activeElement as HTMLElement | null)?.blur()
  await waitFor(() => expect(root).toHaveAttribute('data-faded', 'true'), { timeout: 4000 })
  const bar = root.querySelector<HTMLElement>('button')!.parentElement!
  await atRest(bar)
  await waitFor(() => expect(getComputedStyle(bar).opacity).toBe('0'))
}

/**
 * A clip that was asked to play and has nothing to show: the browser has no source to load. The
 * spinner sits over the picture, a half circle turning on a faint ring, and takes no clicks.
 *
 * @summary the loading spinner over a clip that cannot start yet
 */
export const Loading = meta.story({
  render: () => (
    <VideoFrame ratio="16-9" width={588}>
      <VideoPlayer initialMuted label="Sample clip" poster={sampleVideo('16-9').poster} />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await startWithoutSource(canvas, canvasElement, userEvent)
    await expectSpinnerLook(canvasElement)
    await expect(canvasElement.querySelector('[data-error]')).toBeNull()
    await expect(canvas.queryByRole('button', { name: 'Play' })).toBeNull()
    await expectBarFades(canvasElement)
  },
})

/**
 * The same state on a tall clip, which is the shape a phone shows. The spinner stays 64 pixels
 * and centred.
 *
 * @summary the loading spinner over a tall clip
 */
export const LoadingPortrait = meta.story({
  tags: HIDDEN,
  render: () => (
    <VideoFrame maxHeight={540} ratio="9-16" width={588}>
      <VideoPlayer initialMuted label="Sample clip" poster={sampleVideo('9-16').poster} />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await startWithoutSource(canvas, canvasElement, userEvent)
    await expectSpinnerLook(canvasElement)
    await expectBarFades(canvasElement)
  },
})

/** A clip whose file is not there yet: the source comes from a button, as a slow network would. */
function BlockedClip() {
  const [src, setSrc] = useState<string | undefined>(undefined)
  const { poster, src: file } = sampleVideo('16-9')
  return (
    <>
      <p>
        <button onClick={() => setSrc(file)} type="button">
          Load clip
        </button>
      </p>
      <VideoFrame ratio="16-9" width={588}>
        <VideoPlayer initialMuted label="Sample clip" poster={poster} src={src} />
      </VideoFrame>
    </>
  )
}

/**
 * Play on a clip with no file shows the spinner, and a pause takes it away. Play again shows it
 * again. When the file arrives and the clip plays, the spinner is gone and stays gone.
 *
 * @summary the spinner shows while a clip waits for its file, and clears on pause and on play
 */
export const LoadingClears = meta.story({
  tags: HIDDEN,
  render: () => <BlockedClip />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const video = await startWithoutSource(canvas, canvasElement, userEvent)
    video.pause()
    await waitFor(() => expect(spinnerOf(canvasElement)).toBeNull())
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(spinnerOf(canvasElement)).toBeVisible(), { timeout: 5000 })
    canvas.getByRole('button', { name: 'Load clip' }).click()
    await waitFor(() => expect(video.readyState).toBeGreaterThan(0), { timeout: 8000 })
    // A browser may carry on with the play that was waiting, or leave the clip paused.
    if (video.paused) await Promise.resolve(video.play()).catch(() => {})
    await waitFor(() => expect(video.currentTime).toBeGreaterThan(0.2), { timeout: 8000 })
    await expect(spinnerOf(canvasElement)).toBeNull()
    video.pause()
  },
})

/**
 * The keys work with focus inside the player: Space and K play and pause, the arrows and J and
 * L seek, the up and down arrows change the volume, M mutes. On a button Space does that
 * button's work only, and the sliders keep their own arrows.
 *
 * @summary keyboard shortcuts with focus in the player
 */
export const Keyboard = meta.story({
  tags: HIDDEN,
  render: () => (
    <VideoFrame ratio="16-9" width={588}>
      <Clip loop ratio="16-9" />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    const pause = canvas.getByRole('button', { name: 'Pause' })
    await expect(pause).toHaveAttribute('aria-keyshortcuts', 'K Space')
    pause.focus()
    await userEvent.keyboard('k')
    await waitFor(() => expect(video.paused).toBe(true))
    await userEvent.keyboard('k')
    await waitFor(() => expect(video.paused).toBe(false))
    video.pause()

    // Space on a focused button does that button's work, and the clip stays put.
    const mute = canvas.getByRole('button', { name: 'Unmute' })
    mute.focus()
    await userEvent.keyboard(' ')
    await waitFor(() => expect(video.muted).toBe(false))
    await expect(video.paused).toBe(true)
    await userEvent.keyboard('m')
    await waitFor(() => expect(video.muted).toBe(true))

    // The clip is shorter than 5 seconds, so a step reaches an end and stops there. WebKit takes
    // a looping clip from its end back to the start, even while paused, so it stops looping.
    video.loop = false
    video.currentTime = 0
    await waitFor(() => expect(video.seeking).toBe(false))
    await userEvent.keyboard('{ArrowRight}')
    await waitFor(() => expect(video.currentTime).toBeCloseTo(video.duration, 1))
    await userEvent.keyboard('{ArrowLeft}')
    await waitFor(() => expect(video.currentTime).toBe(0))
    await userEvent.keyboard('{ArrowLeft}')
    await expect(video.currentTime).toBe(0)
    await userEvent.keyboard('l')
    await waitFor(() => expect(video.currentTime).toBeCloseTo(video.duration, 1))
    await userEvent.keyboard('0')
    await waitFor(() => expect(video.currentTime).toBe(0))

    // Up on a muted clip starts from silence and unmutes, so unmute at a known volume first.
    await userEvent.keyboard('m')
    await waitFor(() => expect(video.muted).toBe(false))
    video.volume = 0.25
    await userEvent.keyboard('{ArrowUp}')
    await waitFor(() => expect(video.volume).toBeCloseTo(0.36, 2))
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(video.volume).toBeCloseTo(0.25, 2))

    // Keys with a modifier, or sent to the page, change nothing.
    await userEvent.keyboard('{Control>}k{/Control}')
    await expect(video.paused).toBe(true)
    ;(document.activeElement as HTMLElement | null)?.blur()
    await userEvent.keyboard('k')
    await expect(video.paused).toBe(true)
  },
})

/** A click on the picture moves focus into the player, so the keys work at once. */
export const KeyboardAfterPictureClick = Keyboard.extend({
  name: 'Keyboard after a picture click',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    ;(document.activeElement as HTMLElement | null)?.blur()
    await userEvent.click(video)
    await waitFor(() => expect(video.paused).toBe(true))
    await userEvent.keyboard('k')
    await waitFor(() => expect(video.paused).toBe(false))
    await userEvent.keyboard('k')
    await waitFor(() => expect(video.paused).toBe(true))
  },
})

/**
 * A real mouse click on the big button leaves focus on the player, with no ring, and Space, K and
 * M work at once without scrolling the page.
 *
 * @summary the keys work right after a mouse click on Play
 */
export const KeyboardAfterPlayClick = meta.story({
  name: 'Keyboard after a Play click',
  tags: HIDDEN,
  render: () => (
    <>
      <VideoFrame ratio="16-9" width={358}>
        <Clip loop ratio="16-9" />
      </VideoFrame>
      {/* Room to scroll, which Space would do if the player let it through. */}
      <div style={{ height: '200vh' }} />
    </>
  ),
  play: async ({ canvas, canvasElement }) => {
    const { video } = parts(canvasElement)
    await loaded(video)
    const { left, top, width, height } = canvas
      .getByRole('button', { name: 'Play' })
      .getBoundingClientRect()
    const scrolled = window.scrollY
    // Only a real click and real keys show this, so the Storybook UI stops here.
    if (!(await clickAt(left + width / 2, top + height / 2))) return
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    const player = canvas.getByRole('group', { name: 'Sample clip' })
    await waitFor(() => expect(player).toHaveFocus())
    await expect(getComputedStyle(player).outlineStyle).toBe('none')

    await pressKeys('k')
    await waitFor(() => expect(video.paused).toBe(true))
    await pressKeys('m')
    await waitFor(() => expect(video.muted).toBe(false))
    await pressKeys(' ')
    await waitFor(() => expect(video.paused).toBe(false))
    await expect(window.scrollY).toBe(scrolled)
  },
})

/**
 * A video with no sound: a "No audio" note in the top right corner, over the picture. It takes no
 * clicks and stays clear of the controls.
 *
 * @summary the "No audio" note on a silent video
 */
export const NoAudio = meta.story({
  name: 'No audio',
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <VideoPlayer initialMuted label="Sample clip" noAudio poster={sampleVideo('16-9').poster}>
        <source src={sampleVideo('16-9').src} type="video/webm" />
      </VideoPlayer>
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement }) => {
    const note = canvas.getByText('No audio')
    const box = note.parentElement!.getBoundingClientRect()
    const rect = note.getBoundingClientRect()
    await expect(Math.round(box.right - rect.right)).toBe(8)
    await expect(Math.round(rect.top - box.top)).toBe(8)
    await expect(getComputedStyle(note).pointerEvents).toBe('none')
    await loaded(canvasElement.querySelector('video')!)
    const controls = canvas.getAllByRole('button')
    for (const control of controls) {
      // What it draws: the big Play button's tap area is the whole picture.
      const other = (control.querySelector('svg') ?? control).getBoundingClientRect()
      const overlaps =
        other.bottom > rect.top &&
        other.top < rect.bottom &&
        other.right > rect.left &&
        other.left < rect.right
      await expect(overlaps ? control.getAttribute('aria-label') : null).toBeNull()
    }
  },
})

const mouse = { button: 0, pointerType: 'mouse' }
const finger = { button: 0, pointerType: 'touch' }

/** A clip that plays once, with buttons outside it that hide the page it is on and show it again. */
function HideableClip({ preload }: { preload?: 'none' }) {
  const [mode, setMode] = useState<'hidden' | 'visible'>('visible')
  const { poster, src } = sampleVideo('16-9')
  return (
    <>
      <p>
        <button onClick={() => setMode('hidden')} type="button">
          Hide page
        </button>
        <button onClick={() => setMode('visible')} type="button">
          Show page
        </button>
      </p>
      <VideoFrame ratio="16-9" width={588}>
        <Activity mode={mode}>
          <VideoPlayer initialMuted label="Sample clip" poster={poster} preload={preload}>
            <source src={src} type="video/webm" />
          </VideoPlayer>
        </Activity>
      </VideoFrame>
    </>
  )
}

/** Starts the clip with a press, and waits until it is under way. */
async function start(
  canvas: { getByRole: (role: 'button', options: { name: string }) => HTMLElement },
  video: HTMLVideoElement,
  userEvent: { click: (element: Element) => Promise<void> },
) {
  await loaded(video)
  await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
  await waitFor(() => expect(video.currentTime).toBeGreaterThan(0.3), { timeout: 5000 })
}

/** The connection drops, or the file turns out to be broken, as the video element reports it. */
function breakClip(video: HTMLVideoElement, code = 2) {
  Object.defineProperty(video, 'error', { configurable: true, value: { code } })
  video.dispatchEvent(new Event('error'))
  Reflect.deleteProperty(video, 'error')
}

/** Holds back the player's reloads, so a story says when each one succeeds or fails. */
function holdLoads(video: HTMLVideoElement) {
  const held = { count: 0, release: () => Reflect.deleteProperty(video, 'load') }
  video.load = () => {
    held.count += 1
  }
  return held
}

/** Takes the browser offline, or back online, as far as the page can tell. */
function connection(online: boolean) {
  if (online) {
    Reflect.deleteProperty(navigator, 'onLine')
    window.dispatchEvent(new Event('online'))
  } else {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
  }
}

function pause(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * A clip that drops while the browser is offline waits for the connection. Meanwhile the controls
 * show what the reader asks for, and it all applies once the clip is back.
 */
export const DropWhileOffline = meta.story({
  tags: HIDDEN,
  render: () => <HideableClip />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await start(canvas, video, userEvent)
    const player = canvas.getByRole('group', { name: 'Sample clip' })
    const seek = canvas.getByRole('slider', { name: 'Seek' })
    const held = holdLoads(video)
    try {
      connection(false)
      video.pause()
      await video.play()
      breakClip(video)
      player.focus()
      await expect(canvasElement.querySelector('[data-error]')).toBeNull()

      await userEvent.keyboard('k')
      await expect(await canvas.findByRole('button', { name: 'Play' })).toBeVisible()
      await userEvent.keyboard('k')
      await expect(await canvas.findByRole('button', { name: 'Pause' })).toBeVisible()
      // Sent to its end, a clip that does not loop rests there, and Play starts it over.
      await userEvent.keyboard('l')
      await expect(await canvas.findByRole('button', { name: 'Play' })).toBeVisible()
      await expect(seek.getAttribute('aria-valuetext')).toMatch(/^3 seconds of 3 seconds$/)
      await userEvent.keyboard('k')
      await expect(await canvas.findByRole('button', { name: 'Pause' })).toBeVisible()
      await expect(seek).toHaveAttribute('aria-valuetext', '0 seconds of 3 seconds')
      await fireEvent.input(seek, { target: { value: '1.5' } })
      await waitFor(() => expect(seek).toHaveAttribute('aria-valuetext', '1 second of 3 seconds'))

      // Offline, no try is spent.
      await pause(300)
      await expect(held.count).toBe(0)
      held.release()
      connection(true)
      await waitFor(() => expect(video.currentTime).toBeGreaterThanOrEqual(1.4), { timeout: 8000 })
      await waitFor(() => expect(video.paused).toBe(false))
      video.pause()
    } finally {
      held.release()
      connection(true)
    }
  },
})

/** A clip paused from elsewhere while it waits comes back paused. A new load ends the recovery. */
export const DropThenPaused = meta.story({
  tags: HIDDEN,
  render: () => <HideableClip />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await start(canvas, video, userEvent)
    try {
      connection(false)
      breakClip(video)
      video.pause()
      await expect(await canvas.findByRole('button', { name: 'Play' })).toBeVisible()
      connection(true)
      await waitFor(() => expect(video.readyState).toBeGreaterThan(0), { timeout: 8000 })
      await pause(300)
      await expect(video.paused).toBe(true)

      await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
      await waitFor(() => expect(video.paused).toBe(false))
      connection(false)
      breakClip(video)
      // Someone else loads the element: the recovery stands down, and coming online adds nothing.
      video.load()
      await waitFor(() => expect(video.readyState).toBeGreaterThan(0), { timeout: 8000 })
      let loads = 0
      video.addEventListener('loadstart', () => (loads += 1))
      connection(true)
      await pause(300)
      await expect(loads).toBe(0)
      await expect(canvasElement.querySelector('[data-error]')).toBeNull()
    } finally {
      connection(true)
    }
  },
})

/**
 * Five reloads that fail put up the message, which takes the focus the controls had. When the
 * connection comes back the player tries once more, and the clip returns.
 */
export const DropGivesUp = meta.story({
  tags: HIDDEN,
  render: () => <HideableClip preload="none" />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.currentTime).toBeGreaterThan(0.3), { timeout: 8000 })
    const player = canvas.getByRole('group', { name: 'Sample clip' })
    const held = holdLoads(video)
    try {
      canvas.getByRole('button', { name: 'Pause' }).focus()
      breakClip(video)
      for (let tried = 1; tried <= 5; tried += 1) {
        await waitFor(() => expect(held.count).toBe(tried), { timeout: 6000 })
        // A clip that loads nothing until a play borrows `metadata` to fetch its length.
        await expect(video.preload).toBe('metadata')
        breakClip(video, 4)
      }
      const message = await canvas.findByRole('alert')
      await expect(message).toHaveTextContent(GONE)
      await waitFor(() => expect(document.activeElement).toBe(message))
      await expect(video.paused).toBe(true)
      await expect(video.preload).toBe('none')
      await userEvent.keyboard('k')
      await expect(video.paused).toBe(true)

      // Hidden and shown again, the message still listens for the connection.
      canvas.getByRole('button', { name: 'Hide page' }).click()
      await waitFor(() => expect(player).not.toBeVisible())
      canvas.getByRole('button', { name: 'Show page' }).click()
      await waitFor(() => expect(player).toBeVisible())
      message.focus()
      window.dispatchEvent(new Event('online'))
      await waitFor(() => expect(held.count).toBe(6))
      held.release()
      video.load()
      await waitFor(() => expect(canvas.queryByRole('alert')).toBeNull(), { timeout: 8000 })
      await waitFor(() => expect(document.activeElement).toBe(player))
    } finally {
      held.release()
    }
  },
})

/** A page hidden in the middle of a recovery carries it on when it is shown, and stays paused. */
export const DropWhileHidden = meta.story({
  tags: HIDDEN,
  render: () => <HideableClip />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await start(canvas, video, userEvent)
    const player = canvas.getByRole('group', { name: 'Sample clip' })
    const hideAndShow = async () => {
      canvas.getByRole('button', { name: 'Hide page' }).click()
      await waitFor(() => expect(player).not.toBeVisible())
      await expect(video.paused).toBe(true)
      canvas.getByRole('button', { name: 'Show page' }).click()
      await waitFor(() => expect(player).toBeVisible())
    }
    const held = holdLoads(video)
    try {
      // Hidden while it waits its turn.
      connection(false)
      breakClip(video)
      await hideAndShow()
      connection(true)
      await waitFor(() => expect(held.count).toBe(1))
      // Hidden while it loads, and the clip turns out to be there already.
      await hideAndShow()
      await expect(await canvas.findByRole('button', { name: 'Play' })).toBeVisible()
      await expect(canvasElement.querySelector('[data-error]')).toBeNull()

      // Hidden while it loads, and the load had failed meanwhile: it tries again.
      breakClip(video)
      await waitFor(() => expect(held.count).toBe(2), { timeout: 4000 })
      Object.defineProperty(video, 'networkState', { configurable: true, value: 3 })
      await hideAndShow()
      await waitFor(() => expect(held.count).toBe(3), { timeout: 4000 })
      Reflect.deleteProperty(video, 'networkState')
      video.dispatchEvent(new Event('loadedmetadata'))
      await waitFor(() => expect(canvasElement.querySelector('[data-error]')).toBeNull())
    } finally {
      Reflect.deleteProperty(video, 'networkState')
      held.release()
      connection(true)
    }
  },
})

/**
 * After a reload the browser may refuse to play without a press: the clip rests, paused. A press
 * while it reloads is kept, and a clip that then starts by itself is paused again.
 */
export const DropThenRefused = meta.story({
  tags: HIDDEN,
  render: () => <HideableClip />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await start(canvas, video, userEvent)
    video.play = () => Promise.reject(new DOMException('No press', 'NotAllowedError'))
    try {
      breakClip(video)
      await expect(
        await canvas.findByRole('button', { name: 'Play' }, { timeout: 8000 }),
      ).toBeVisible()
      await expect(canvasElement.querySelector('[data-error]')).toBeNull()
    } finally {
      Reflect.deleteProperty(video, 'play')
    }
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false))
    const held = holdLoads(video)
    try {
      breakClip(video)
      await waitFor(() => expect(held.count).toBe(1))
      canvas.getByRole('group', { name: 'Sample clip' }).focus()
      await userEvent.keyboard('k')
      video.dispatchEvent(new Event('playing'))
      await waitFor(() => expect(video.paused).toBe(true))
      await expect(canvas.getByRole('button', { name: 'Play' })).toBeVisible()
    } finally {
      held.release()
    }
  },
})

/** A file that breaks while playing shows its message at once, which takes the controls' focus. */
export const BreaksWhilePlaying = meta.story({
  tags: HIDDEN,
  render: () => <HideableClip />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await start(canvas, video, userEvent)
    canvas.getByRole('button', { name: 'Pause' }).focus()
    breakClip(video, 3)
    const message = await canvas.findByRole('alert')
    await expect(message).toHaveTextContent(BROKEN)
    await waitFor(() => expect(document.activeElement).toBe(message))
    await expect(video.paused).toBe(true)
    await expect(canvas.queryByRole('slider')).toBeNull()
    // Metadata arriving after all takes the message away.
    video.dispatchEvent(new Event('loadedmetadata'))
    await waitFor(() => expect(canvas.queryByRole('alert')).toBeNull())
  },
})

/**
 * A play the browser refuses leaves the Play button. A source that failed is loaded again on the
 * press, so it fails again instead of waiting for ever.
 */
export const PlayRefused = meta.story({
  tags: HIDDEN,
  render: () => <HideableClip />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await loaded(video)
    const held = holdLoads(video)
    let refusal = 'NotAllowedError'
    video.play = () => Promise.reject(new DOMException('Refused', refusal))
    try {
      const play = canvas.getByRole('button', { name: 'Play' })
      await userEvent.click(play)
      refusal = 'AbortError'
      await userEvent.click(play)
      await expect(held.count).toBe(0)
      Object.defineProperty(video, 'networkState', { configurable: true, value: 3 })
      await userEvent.click(play)
      await expect(held.count).toBe(1)
      await expect(video.paused).toBe(true)
      await expect(canvas.getByRole('button', { name: 'Play' })).toBeVisible()
    } finally {
      Reflect.deleteProperty(video, 'networkState')
      Reflect.deleteProperty(video, 'play')
      held.release()
    }
  },
})

/**
 * A clip whose owner could not get its source says so, and offers Try again. A double click on the
 * message still asks for fullscreen.

 */
export const ErrorTryAgain = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { onRetry: fn(), unavailable: true },
  render: ({ onRetry, unavailable }) => (
    <VideoFrame ratio="16-9" width={588}>
      <VideoPlayer
        label="Sample clip"
        onRetry={onRetry}
        ownsReload
        poster={sampleVideo('16-9').poster}
        unavailable={unavailable}
      />
    </VideoFrame>
  ),
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const message = canvasElement.querySelector<HTMLElement>('[data-error]')!
    await expect(message).toHaveTextContent(GONE)
    await userEvent.click(canvas.getByRole('button', { name: 'Try again' }))
    await expect(args.onRetry).toHaveBeenCalledTimes(1)
    const player = canvas.getByRole('group', { name: 'Sample clip' })
    const asked = fn(() => Promise.resolve())
    player.requestFullscreen = asked
    await fireEvent.dblClick(message)
    await expect(asked).toHaveBeenCalledTimes(1)
    Reflect.deleteProperty(player, 'requestFullscreen')
  },
})

/**
 * The bar stays up while the mouse is on it or a finger or button holds the progress bar, goes at
 * once when the mouse leaves the player, and the volume pop-up follows the pointer.
 */
export const PointerHoldsTheBar = meta.story({
  tags: HIDDEN,
  render: () => (
    <VideoFrame ratio="16-9" width={588}>
      <Clip loop ratio="16-9" />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { root, video } = parts(canvasElement)
    await start(canvas, video, userEvent)
    // Linux WebKit doesn't loop the clip, and at its end the engine starts a paused clip again and
    // ignores a seek. So the story takes it back before it gets there.
    video.addEventListener('timeupdate', () => {
      if (video.currentTime > 2.5) video.currentTime = 0.5
    })
    ;(document.activeElement as HTMLElement | null)?.blur()
    const player = canvas.getByRole('group', { name: 'Sample clip' })
    const seek = canvas.getByRole('slider', { name: 'Seek' })
    const volume = canvas.getByLabelText('Volume')
    const speaker = canvas.getByRole('button', { name: 'Unmute' })
    const bar = seek.parentElement!.parentElement!
    const popup = root.querySelector('[data-open]')!
    const faded = (value: boolean) => expect(root).toHaveAttribute('data-faded', String(value))

    await fireEvent.pointerOver(player, mouse)
    await faded(false)
    await fireEvent.pointerOut(player, mouse)
    await faded(true)
    // A finger moving over the picture reveals nothing.
    await fireEvent.pointerMove(video, finger)
    await faded(true)

    await fireEvent.pointerOver(bar, mouse)
    await pause(1800)
    await faded(false)
    await fireEvent.pointerOut(bar, mouse)
    await waitFor(() => faded(true), { timeout: 4000 })

    await fireEvent.pointerDown(seek, mouse)
    await fireEvent.pointerOut(player, mouse)
    await pause(1800)
    await faded(false)
    await fireEvent.input(seek, { target: { value: '2' } })
    await waitFor(() => expect(video.currentTime).toBeGreaterThanOrEqual(1.9))
    await fireEvent.pointerUp(seek, mouse)
    await waitFor(() => faded(true), { timeout: 4000 })

    // The pop-up stays while its slider is held, though the pointer wandered off.
    await fireEvent.pointerOver(speaker, mouse)
    await expect(popup).toHaveAttribute('data-open', 'true')
    await fireEvent.pointerDown(volume, mouse)
    await fireEvent.pointerOut(speaker, mouse)
    await expect(popup).toHaveAttribute('data-open', 'true')
    await fireEvent.input(volume, { target: { value: '0.8' } })
    await waitFor(() => expect(video.volume).toBeCloseTo(0.64, 2))
    await expect(video.muted).toBe(false)
    await fireEvent.input(volume, { target: { value: '0' } })
    await waitFor(() => expect(video.muted).toBe(true))
    await expect(volume).toHaveAttribute('aria-valuetext', 'Muted')
    await fireEvent.pointerUp(volume, mouse)
    await expect(popup).toHaveAttribute('data-open', 'false')

    // A silent clip comes back at a quarter from the speaker.
    await userEvent.click(speaker)
    await waitFor(() => expect(video.volume).toBeCloseTo(0.25, 2))
    await expect(video.muted).toBe(false)

    // A finger on the picture closes the pop-up.
    await fireEvent.pointerOver(speaker, mouse)
    await expect(popup).toHaveAttribute('data-open', 'true')
    await fireEvent.pointerDown(video, finger)
    await expect(popup).toHaveAttribute('data-open', 'false')

    // Pointing at the speaker closes the settings menu. A press the browser takes over is no click.
    canvas.getByRole('button', { name: 'Settings' }).click()
    await canvas.findByRole('menu')
    await fireEvent.pointerOver(speaker, mouse)
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    canvas.getByRole('button', { name: 'Settings' }).click()
    await canvas.findByRole('menu')
    await fireEvent.pointerDown(video, finger)
    await fireEvent.pointerCancel(video, finger)
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    await userEvent.click(video)
    await waitFor(() => expect(video.paused).toBe(true))

    // A held key switches once, and Shift with Space or an arrow stays the page's.
    player.focus()
    await fireEvent.keyDown(player, { key: 'k', repeat: true })
    await fireEvent.keyDown(player, { key: ' ', shiftKey: true })
    await expect(video.paused).toBe(true)
    await expect(await fireEvent.keyDown(player, { key: 'x' })).toBe(true)
    await userEvent.keyboard(' ')
    await waitFor(() => expect(video.paused).toBe(false))
    video.pause()
  },
})

/**
 * F, the button and a double click fill the screen and leave it. While the settings menu is open
 * in fullscreen the player asks to keep Escape for it, and a hidden page leaves fullscreen.
 */
export const Fullscreen = meta.story({
  tags: HIDDEN,
  render: () => <HideableClip />,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await start(canvas, video, userEvent)
    video.pause()
    const player = canvas.getByRole('group', { name: 'Sample clip' })
    let filling: Element | null = null
    const change = (next: Element | null) => {
      filling = next
      document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    }
    const leaveScreen = fn(() => change(null))
    const keyboard = { lock: fn(() => Promise.resolve()), unlock: fn() }
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => filling,
    })
    Object.defineProperty(navigator, 'keyboard', { configurable: true, value: keyboard })
    document.exitFullscreen = leaveScreen
    player.requestFullscreen = () => change(player)
    try {
      player.focus()
      await userEvent.keyboard('f')
      const leave = await canvas.findByRole('button', { name: 'Exit fullscreen' })
      canvas.getByRole('button', { name: 'Settings' }).click()
      await canvas.findByRole('menu')
      await waitFor(() => expect(keyboard.lock).toHaveBeenCalledWith(['Escape']))
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(keyboard.unlock).toHaveBeenCalled())
      leave.click()
      await canvas.findByRole('button', { name: 'Enter fullscreen' })

      // A double click on the picture fills the screen and leaves the clip as it was.
      await userEvent.dblClick(video)
      await canvas.findByRole('button', { name: 'Exit fullscreen' })
      await waitFor(() => expect(video.paused).toBe(true))
      canvas.getByRole('button', { name: 'Hide page' }).click()
      await waitFor(() => expect(leaveScreen).toHaveBeenCalledTimes(2))
      canvas.getByRole('button', { name: 'Show page' }).click()
      await waitFor(() => expect(player).toBeVisible())

      // A refusal, going in or coming out, changes nothing.
      player.requestFullscreen = () => Promise.reject(new TypeError('Refused'))
      ;(await canvas.findByRole('button', { name: 'Enter fullscreen' })).click()
      await pause(100)
      await expect(canvas.getByRole('button', { name: 'Enter fullscreen' })).toBeVisible()
      await change(player)
      document.exitFullscreen = () => Promise.reject(new TypeError('Refused'))
      ;(await canvas.findByRole('button', { name: 'Exit fullscreen' })).click()
      await pause(100)
      await expect(canvas.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible()
      await change(null)

      // An iPhone fills the screen with the video alone, and refuses until it knows its size.
      Object.defineProperty(player, 'requestFullscreen', { configurable: true, value: undefined })
      const native = fn()
      Object.defineProperty(video, 'webkitEnterFullscreen', { configurable: true, value: native })
      ;(await canvas.findByRole('button', { name: 'Enter fullscreen' })).click()
      await expect(native).toHaveBeenCalledTimes(1)
      native.mockImplementation(() => {
        throw new DOMException('Not ready', 'InvalidStateError')
      })
      canvas.getByRole('button', { name: 'Enter fullscreen' }).click()
      await expect(native).toHaveBeenCalledTimes(2)
      await expect(canvas.getByRole('button', { name: 'Enter fullscreen' })).toBeVisible()
    } finally {
      Reflect.deleteProperty(document, 'fullscreenElement')
      Reflect.deleteProperty(document, 'exitFullscreen')
      Reflect.deleteProperty(navigator, 'keyboard')
      Reflect.deleteProperty(player, 'requestFullscreen')
      Reflect.deleteProperty(video, 'webkitEnterFullscreen')
    }
  },
})

/** A part whose file fails to arrive the first time, as on a dropped connection. */
function flakyImport() {
  let tries = 0
  return async () => {
    tries += 1
    if (tries === 1) throw new TypeError('Failed to fetch')
    return 'the controls'
  }
}

const flakyPart = lazyPart(flakyImport())

function FlakyPart() {
  const video = useRef<HTMLVideoElement>(null)
  const [part, failed] = useLazyPart(flakyPart, video)
  return <p role="status">{part ? `Loaded ${part}` : failed ? 'Could not load' : 'Loading'}</p>
}

/** A player part that can't be fetched is fetched again when the browser is back online. */
export const PartLoadsAgain = meta.story({
  tags: HIDDEN,
  render: () => <FlakyPart />,
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Could not load'))
    window.dispatchEvent(new Event('online'))
    await waitFor(() => expect(canvas.getByRole('status')).toHaveTextContent('Loaded the controls'))
  },
})
