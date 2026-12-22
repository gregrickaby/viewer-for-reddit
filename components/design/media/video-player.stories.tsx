import { Activity, useState } from 'react'
import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { VideoError, VideoPlayer } from '@/components/design/media/video-player'
import { PostCard } from '@/components/design/post/post-card'
import { VotePost } from '@/components/design/post/vote'
import { boxOf, expectApprovedLook, pressKey, atRest } from '@/components/design/story/play'
import {
  MISSING_CAPTIONS,
  SAMPLE_CAPTIONS,
  SAMPLE_WORD_CAPTIONS,
  sampleAvatar,
  sampleVideo,
  type RatioKey,
} from '@/components/design/story/sample-media'
import { Still, VideoFrame } from '@/components/design/story/video-frame'
import { Action } from '@/components/design/ui/action'

/**
 * A sample clip with its poster and a captions track, as a post's player gets them. It starts
 * muted, as a feed video does, so the browser lets the stories play it without a real click.
 */
function Clip({ loop, ratio }: { loop?: boolean; ratio: RatioKey }) {
  const { poster, src } = sampleVideo(ratio)
  return (
    <VideoPlayer initialMuted label="Sample clip" loop={loop} poster={poster}>
      <source src={src} type="video/webm" />
      <track kind="captions" label="English" src={SAMPLE_CAPTIONS} srcLang="en" />
    </VideoPlayer>
  )
}

/** A sample clip with a small preview file for the progress bar, which is the clip itself. */
function PreviewClip() {
  const { poster, src } = sampleVideo('16-9')
  return (
    <VideoPlayer initialMuted label="Sample clip" poster={poster} preview={src}>
      <source src={src} type="video/webm" />
    </VideoPlayer>
  )
}

const meta = preview.meta({
  title: 'Organisms/Video player',
  component: VideoPlayer,
  args: { label: 'Sample clip' },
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

/** The clip with captions, as an island that remembers the choice would pass them. */
function CaptionedClip({
  captions = SAMPLE_WORD_CAPTIONS,
  initialCaptions,
  loop,
  onCaptionsChange,
  qualities,
  ratio = '16-9',
}: {
  captions?: string
  initialCaptions?: boolean
  loop?: boolean
  onCaptionsChange?: (on: boolean) => void
  qualities?: readonly string[]
  ratio?: RatioKey
}) {
  const { poster, src } = sampleVideo(ratio)
  return (
    <VideoPlayer
      captions={captions}
      initialCaptions={initialCaptions}
      initialMuted
      label="Sample clip"
      loop={loop}
      onCaptionsChange={onCaptionsChange}
      onQualityChange={qualities ? () => {} : undefined}
      poster={poster}
      qualities={qualities}
    >
      <source src={src} type="video/webm" />
    </VideoPlayer>
  )
}

interface PlayContext {
  canvas: {
    findByRole: (role: string, options: { name: string | RegExp }) => Promise<HTMLElement>
    getByRole: (role: string, options: { name: string }) => HTMLElement
    queryByRole: (role: string, options?: { name: string }) => HTMLElement | null
  }
  canvasElement: HTMLElement
  userEvent: { click: (element: Element) => Promise<void> }
}

/** Starts the clip, then parks it at a time, so the cue showing is known. */
async function parkAt(
  { canvas, canvasElement, userEvent }: PlayContext,
  seconds: number,
): Promise<HTMLVideoElement> {
  const { video } = parts(canvasElement)
  await loaded(video)
  await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
  await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
  video.pause()
  video.currentTime = seconds
  await waitFor(() => expect(Math.abs(video.currentTime - seconds)).toBeLessThan(0.05))
  return video
}

/** A player this wide has the CC button; a narrower one has the menu row. */
function hasCaptionButton(frame: HTMLElement) {
  return frame.getBoundingClientRect().width > 400
}

/** Turns captions on or off the way the player's width allows: the CC button, or the menu row. */
async function chooseCaptions({ canvas, canvasElement, userEvent }: PlayContext, on: boolean) {
  const { frame } = parts(canvasElement)
  if (hasCaptionButton(frame)) {
    const button = canvas.getByRole('button', { name: 'Captions' })
    if (button.getAttribute('aria-pressed') !== String(on)) await userEvent.click(button)
    return
  }
  canvas.getByRole('button', { name: 'Settings' }).click()
  await userEvent.click(await canvas.findByRole('menuitem', { name: /Captions/ }))
  await userEvent.click(canvas.getByRole('menuitemradio', { name: on ? 'On' : 'Off' }))
  await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
}

function captionBox(canvasElement: HTMLElement) {
  return canvasElement.querySelector<HTMLElement>('[data-captions]')
}

/** The box's text, with its author line breaks. */
async function captionText(canvasElement: HTMLElement, text: string) {
  await waitFor(() => expect(captionBox(canvasElement)?.innerText).toBe(text), { timeout: 4000 })
}

/** The look of one cue: 16px sans-serif on 75% black, padded 8, square, with no shadow. */
async function expectCueLook(cue: HTMLElement) {
  const style = getComputedStyle(cue)
  await expect(style.fontSize).toBe('16px')
  await expect(parseFloat(style.lineHeight)).toBeCloseTo(19.2, 2)
  await expect(style.paddingTop).toBe('8px')
  await expect(style.paddingLeft).toBe('8px')
  await expect(style.color).toBe('rgb(255, 255, 255)')
  await expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0.75)')
  await expect(style.borderRadius).toBe('0px')
  await expect(style.boxShadow).toBe('none')
  await expect(style.textShadow).toBe('none')
  await expect(style.whiteSpace).toBe('pre-line')
}

/** The box sits centered on the player, its bottom 1% of the width above the 42px line. */
async function expectCuePlace(frame: HTMLElement, cue: HTMLElement) {
  const around = frame.getBoundingClientRect()
  const box = cue.getBoundingClientRect()
  await expect(Math.abs(box.left + box.width / 2 - (around.left + around.width / 2))).toBeLessThan(
    1,
  )
  await expect(Math.abs(around.bottom - 42 - around.width * 0.01 - box.bottom)).toBeLessThan(1)
}

/**
 * Captions on. A file with one cue per word underlines the spoken word, over two lines. The box
 * is 16px white text on 75% black, padded 8, centered, and ends 1% of the width above the
 * controls' line. It keeps its height and place when the cue is a short line, and a press on
 * it goes to the picture. The CC button reports its state and tells its owner.
 *
 * @summary captions on, a two-line cue and a short one
 */
export const CaptionsOn = meta.story({
  args: { onCaptionsChange: fn() },
  render: (args) => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <CaptionedClip initialCaptions onCaptionsChange={args.onCaptionsChange} />
    </VideoFrame>
  ),
  play: async (context) => {
    const { canvas, canvasElement, userEvent, args } = context
    const { frame } = parts(canvasElement)
    const video = await parkAt(context, 0.1)
    if (hasCaptionButton(frame)) {
      const button = await canvas.findByRole('button', { name: 'Captions' })
      await expect(button).toHaveAttribute('aria-pressed', 'true')
      await expect(boxOf(button)).toEqual({ width: 42, height: 42 })
    }
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    const cue = captionBox(canvasElement)!.querySelector('p')!
    await expectCueLook(cue)
    await expectCuePlace(frame, cue)
    await expect(cue.getBoundingClientRect().height).toBeCloseTo(54.4, 0)
    // Only the spoken word is underlined.
    const underlined = cue.querySelectorAll('u')
    await expect(underlined).toHaveLength(1)
    await expect(underlined[0]).toHaveTextContent('Two')
    await expect(getComputedStyle(underlined[0]!).textDecorationLine).toBe('underline')
    await expect(getComputedStyle(underlined[0]!).textDecorationThickness).toBe('1.5px')
    await expect(getComputedStyle(cue).textDecorationLine).toBe('none')
    // The browser draws no box of its own, and nothing is a live region.
    await expect(video.textTracks[0]?.mode).toBe('hidden')
    await expect(canvasElement.querySelector('[aria-live]')).toBeNull()
    // The word moves on with the clip.
    video.currentTime = 1.65
    await waitFor(() =>
      expect(captionBox(canvasElement)!.querySelector('u')).toHaveTextContent('flowers'),
    )
    // A press on the box goes to the picture.
    const box = cue.getBoundingClientRect()
    await expect(
      document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2),
    ).toBe(video)
    // The short line keeps the same bottom edge, and the author's break stays out.
    video.currentTime = 2.5
    await captionText(canvasElement, 'Look closer now')
    const short = captionBox(canvasElement)!.querySelector('p')!
    await expect(short.getBoundingClientRect().height).toBeCloseTo(35.2, 0)
    await expectCuePlace(frame, short)
    // The CC button turns it off and on, and tells the owner.
    await chooseCaptions(context, false)
    await expect(args.onCaptionsChange).toHaveBeenLastCalledWith(false)
    await waitFor(() => expect(captionBox(canvasElement)).toBeNull())
    await chooseCaptions(context, true)
    await expect(args.onCaptionsChange).toHaveBeenLastCalledWith(true)
    await captionText(canvasElement, 'Look closer now')
    video.pause()
    await userEvent.unhover(frame)
  },
})

/**
 * The file has cues, but the owner remembered captions off. The CC button shows its outline
 * glyph, nothing is drawn over the picture, and pressing it turns captions on.
 *
 * @summary captions available and off
 */
export const CaptionsOff = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <CaptionedClip />
    </VideoFrame>
  ),
  play: async (context) => {
    const { canvas, canvasElement, userEvent } = context
    const { frame } = parts(canvasElement)
    const video = await parkAt(context, 0.1)
    const wide = hasCaptionButton(frame)
    const button = wide ? await canvas.findByRole('button', { name: 'Captions' }) : null
    // Wait for the file: the button, or on a phone the menu row, appears once it has cues.
    if (!wide) {
      canvas.getByRole('button', { name: 'Settings' }).click()
      await canvas.findByRole('menuitem', { name: /Captions/ })
      await userEvent.keyboard('{Escape}')
    }
    const outline = button?.innerHTML
    if (button) await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(captionBox(canvasElement)).toBeNull()
    // On shows the box, and off takes it away again: the story ends with captions off.
    await chooseCaptions(context, true)
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    if (button) await expect(button.innerHTML).not.toBe(outline)
    await chooseCaptions(context, false)
    await waitFor(() => expect(captionBox(canvasElement)).toBeNull())
    if (button) {
      await expect(button).toHaveAttribute('aria-pressed', 'false')
      await expect(button.innerHTML).toBe(outline)
    }
    video.pause()
    await userEvent.unhover(frame)
  },
})

/**
 * A cue that is one short line is a box one line tall, at the same place as the longer cues.
 *
 * @summary a one-line caption
 */
export const CaptionsOneLine = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <CaptionedClip initialCaptions />
    </VideoFrame>
  ),
  play: async (context) => {
    const { canvasElement } = context
    const { frame } = parts(canvasElement)
    await parkAt(context, 2.5)
    await captionText(canvasElement, 'Look closer now')
    const cue = captionBox(canvasElement)!.querySelector('p')!
    await expect(cue.getBoundingClientRect().height).toBeCloseTo(35.2, 0)
    await expectCuePlace(frame, cue)
  },
})

/**
 * On a phone the bar has no CC button. The gear's menu has a Captions row between the video
 * quality and the playback speed, with an On and an Off choice, so a phone reader can still
 * turn captions on. The two are never both there.
 *
 * @summary a phone-width player with the Captions row in the menu
 */
export const CaptionsPhone = meta.story({
  args: { onCaptionsChange: fn() },
  render: (args) => (
    <VideoFrame ratio="4-3" width={358}>
      <CaptionedClip onCaptionsChange={args.onCaptionsChange} qualities={['720p', '480p']} />
    </VideoFrame>
  ),
  play: async (context) => {
    const { canvas, canvasElement, userEvent, args } = context
    const { frame } = parts(canvasElement)
    await expect(frame.getBoundingClientRect().width).toBeLessThanOrEqual(358)
    const video = await parkAt(context, 0.1)
    const gear = await canvas.findByRole('button', { name: 'Settings' })
    await expect(canvas.queryByRole('button', { name: 'Captions' })).toBeNull()
    gear.click()
    const menu = await canvas.findByRole('menu', { name: 'Settings' })
    // The file loads after the first play, so the row shows up a moment later.
    await canvas.findByRole('menuitem', { name: /Captions/ })
    const rows = canvas.getAllByRole('menuitem').map((row) => row.textContent)
    // The quality row is left out on a touch screen.
    const touchOnly = matchMedia('(any-hover: none) and (any-pointer: coarse)').matches
    await expect(rows).toEqual(
      touchOnly
        ? ['CaptionsOff', 'Playback speed1x']
        : ['Video qualityAuto', 'CaptionsOff', 'Playback speed1x'],
    )
    const row = canvas.getByRole('menuitem', { name: /Captions/ })
    await userEvent.click(row)
    await expect(canvas.getByRole('menuitemradio', { name: 'Off' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await userEvent.click(canvas.getByRole('menuitemradio', { name: 'On' }))
    await expect(args.onCaptionsChange).toHaveBeenLastCalledWith(true)
    await waitFor(() => expect(canvas.queryByRole('menu')).toBeNull())
    await expect(menu).not.toBeVisible()
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    // The row now reads On, and the bar still has no CC button.
    gear.click()
    await expect((await canvas.findByRole('menuitem', { name: /Captions/ })).textContent).toContain(
      'On',
    )
    await expect(canvas.queryByRole('button', { name: 'Captions' })).toBeNull()
    // The box steps aside for the menu, and stays inside the player when it returns.
    await expect(captionBox(canvasElement)).toBeNull()
    await userEvent.keyboard('{Escape}')
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    const cue = captionBox(canvasElement)!.querySelector('p')!.getBoundingClientRect()
    await expect(cue.left).toBeGreaterThanOrEqual(frame.getBoundingClientRect().left)
    await expect(cue.right).toBeLessThanOrEqual(frame.getBoundingClientRect().right)
    video.pause()
    await userEvent.unhover(gear)
  },
})

/**
 * A player narrower than the cue's line wraps it inside the box instead of overflowing.
 *
 * @summary captions wrap in a very narrow player
 */
export const CaptionsNarrow = meta.story({
  render: () => (
    <VideoFrame ratio="9-16" width={200}>
      <CaptionedClip initialCaptions ratio="9-16" />
    </VideoFrame>
  ),
  play: async (context) => {
    const { canvasElement } = context
    const { frame } = parts(canvasElement)
    await parkAt(context, 0.1)
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    const cue = captionBox(canvasElement)!.querySelector('p')!
    const box = cue.getBoundingClientRect()
    const around = frame.getBoundingClientRect()
    await expect(box.left).toBeGreaterThanOrEqual(around.left)
    await expect(box.right).toBeLessThanOrEqual(around.right)
    await expect(cue.scrollWidth).toBeLessThanOrEqual(cue.clientWidth)
  },
})

/**
 * The captions keep their height when the controls fade, and come back to the same place when
 * they return: they never ride up and down with the bar.
 *
 * @summary the captions stay put while the controls fade
 */
export const CaptionsControlsFaded = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <CaptionedClip initialCaptions loop />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { frame, root, video } = parts(canvasElement)
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    ;(document.activeElement as HTMLElement | null)?.blur()
    video.pause()
    video.currentTime = 0.1
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    await userEvent.hover(video)
    await waitFor(() => expect(root).toHaveAttribute('data-faded', 'false'))
    const up = captionBox(canvasElement)!.querySelector('p')!.getBoundingClientRect()
    video.play().catch(() => {})
    await waitFor(() => expect(video.paused).toBe(false))
    await userEvent.unhover(video)
    await waitFor(() => expect(root).toHaveAttribute('data-faded', 'true'), { timeout: 4000 })
    const bar = canvas.getByRole('button', { name: 'Pause' }).parentElement!
    await atRest(bar)
    await waitFor(() => expect(getComputedStyle(bar).opacity).toBe('0'))
    video.pause()
    video.currentTime = 0.1
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    const down = captionBox(canvasElement)!.querySelector('p')!.getBoundingClientRect()
    await expect(down.bottom).toBeCloseTo(up.bottom, 0)
    await expect(down.height).toBeCloseTo(up.height, 0)
    await expectCuePlace(frame, captionBox(canvasElement)!.querySelector('p')!)
  },
})

/**
 * In fullscreen the box is still drawn, still 16px, at the same place above the controls. The
 * story skips what it can't prove where the browser refuses fullscreen.
 *
 * @summary captions in fullscreen
 */
export const CaptionsFullscreen = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <CaptionedClip initialCaptions />
    </VideoFrame>
  ),
  play: async (context) => {
    const { canvas, canvasElement, userEvent } = context
    const { root } = parts(canvasElement)
    const video = await parkAt(context, 0.1)
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    // A browser with no fullscreen for a box, such as an iPhone's, has nothing to show here.
    if (!HTMLElement.prototype.requestFullscreen) return
    const button = canvas.getByRole('button', { name: 'Enter fullscreen' })
    button.click()
    const player = video.parentElement!
    await new Promise((resolve) => setTimeout(resolve, 600))
    if (document.fullscreenElement === player) {
      const cue = captionBox(canvasElement)!.querySelector('p')!
      await expect(getComputedStyle(cue).fontSize).toBe('16px')
      const around = player.getBoundingClientRect()
      await expect(
        Math.abs(around.bottom - 42 - around.width * 0.01 - cue.getBoundingClientRect().bottom),
      ).toBeLessThan(1)
      video.currentTime = 2.5
      await captionText(canvasElement, 'Look closer now')
      await document.exitFullscreen()
      await waitFor(() => expect(document.fullscreenElement).toBeNull())
    }
    await expect(root).toBeTruthy()
    await userEvent.unhover(button)
  },
})

/**
 * While the settings menu is open the caption box is gone, at any width, and it comes back when
 * the menu closes. Nothing moves, and the CC button and the Captions row keep showing the
 * choice. The volume pop-up, which is small, is drawn over the box instead.
 *
 * @summary the captions step aside while the settings menu is open
 */
export const CaptionsHiddenWithMenu = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <CaptionedClip initialCaptions qualities={['720p', '480p']} />
    </VideoFrame>
  ),
  play: async (context) => {
    const { canvas, canvasElement, userEvent } = context
    const { frame } = parts(canvasElement)
    const video = await parkAt(context, 0.1)
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    const before = captionBox(canvasElement)!.querySelector('p')!.getBoundingClientRect()
    const gear = canvas.getByRole('button', { name: 'Settings' })
    gear.click()
    await canvas.findByRole('menu', { name: 'Settings' })
    await waitFor(() => expect(captionBox(canvasElement)).toBeNull())
    // The choice still shows where it is made.
    if (hasCaptionButton(frame)) {
      await expect(canvas.getByRole('button', { name: 'Captions' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
    } else {
      await expect(canvas.getByRole('menuitem', { name: /Captions/ }).textContent).toContain('On')
    }
    await userEvent.keyboard('{Escape}')
    await captionText(canvasElement, 'Two bees sat on\nthe flowers & waited')
    const after = captionBox(canvasElement)!.querySelector('p')!.getBoundingClientRect()
    await expect(after.bottom).toBeCloseTo(before.bottom, 0)
    await expect(after.left).toBeCloseTo(before.left, 0)
    // The volume pop-up, open, covers the box where they meet.
    const speaker = canvas.getByRole('button', { name: /^(Mute|Unmute)$/ })
    await userEvent.hover(speaker)
    const popup = canvasElement.querySelector<HTMLElement>('[class*="popup"]')!
    await waitFor(() => expect(getComputedStyle(popup).visibility).toBe('visible'))
    const pop = popup.getBoundingClientRect()
    const cue = after
    const px = (Math.max(pop.left, cue.left) + Math.min(pop.right, cue.right)) / 2
    const py = (Math.max(pop.top, cue.top) + Math.min(pop.bottom, cue.bottom)) / 2
    if (Math.min(pop.right, cue.right) > Math.max(pop.left, cue.left)) {
      await expect(popup.contains(document.elementFromPoint(px, py))).toBe(true)
    }
    video.pause()
    await userEvent.unhover(speaker)
    await userEvent.unhover(gear)
  },
})

/**
 * A file that is missing or can't be read leaves out the CC button and the menu row, and the
 * clip plays as before.
 *
 * @summary no captions file: no CC button and no menu row
 */
export const CaptionsMissing = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <CaptionedClip captions={MISSING_CAPTIONS} initialCaptions />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await loaded(video)
    // Nothing is fetched for the track before the first play.
    await expect(canvasElement.querySelector('track')).toBeNull()
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    const track = await waitFor(() => {
      const element = canvasElement.querySelector('track')
      expect(element?.readyState).toBe(3)
      return element!
    })
    await expect(track.track.mode).toBe('hidden')
    await expect(canvas.queryByRole('button', { name: 'Captions' })).toBeNull()
    await expect(canvasElement.querySelector('[data-captions]')).toBeNull()
    canvas.getByRole('button', { name: 'Settings' }).click()
    await canvas.findByRole('menu')
    await expect(canvas.queryByRole('menuitem', { name: /Captions/ })).toBeNull()
    await userEvent.keyboard('{Escape}')
    await expect(video.paused).toBe(false)
    video.pause()
    await userEvent.unhover(canvas.getByRole('button', { name: 'Settings' }))
  },
})

/**
 * The real clip with its captions file, playing: the cues follow the clip, and come back after
 * the loop. Pausing keeps the cue that was showing.
 *
 * @summary a working player whose captions follow the clip
 */
export const CaptionsWithClip = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="16-9" width={588}>
      <CaptionedClip initialCaptions loop />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const { video } = parts(canvasElement)
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    const seen = new Set<string>()
    await waitFor(
      () => {
        const text = captionBox(canvasElement)?.querySelector('u')?.textContent
        if (text) seen.add(text)
        expect(seen.size).toBeGreaterThan(2)
      },
      { timeout: 4000 },
    )
    if (clipsLoop()) {
      // After the loop the first word is underlined again.
      video.currentTime = Math.max(0, video.duration - 0.15)
      await waitFor(() => expect(video.currentTime).toBeLessThan(1), { timeout: 6000 })
      await waitFor(
        () => expect(captionBox(canvasElement)?.querySelector('u')?.textContent).toBe('Two'),
        { timeout: 4000 },
      )
    } else {
      video.currentTime = 0
    }
    video.pause()
    const shown = captionBox(canvasElement)?.textContent
    await new Promise((resolve) => setTimeout(resolve, 400))
    await expect(captionBox(canvasElement)?.textContent).toBe(shown)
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

/** Waits for a quiet page: every still decoded and no fade running, then compares the approved look. */
async function expectErrorScreenshot(canvasElement: HTMLElement, name: string) {
  const images = [...canvasElement.querySelectorAll('img')]
  await waitFor(() =>
    expect(images.every((img) => img.complete && img.naturalWidth > 0)).toBe(true),
  )
  await Promise.all(images.map((img) => img.decode()))
  await new Promise((resolve) => setTimeout(resolve, 500))
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await expectApprovedLook(canvasElement, name, { forcedStates: false })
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
    await expectErrorScreenshot(canvasElement, 'video-error-no-longer-available')
  },
})

/**
 * The message for a file the browser can't play, over a still picture.
 *
 * @summary the error message for a video that cannot be played
 */
export const ErrorCannotBePlayed = meta.story({
  render: () => (
    <VideoFrame ratio="16-9" width={588}>
      <Still ratio="16-9" />
      <VideoError failure="unplayable" />
    </VideoFrame>
  ),
  play: async ({ canvasElement }) => {
    await expectErrorLook(canvasElement, BROKEN)
    await expectErrorScreenshot(canvasElement, 'video-error-cannot-be-played')
  },
})

/**
 * A clip whose only source is a missing file. The error arrives on the `<source>`, not the video,
 * and still covers the player, with no controls left. A captions file that is missing doesn't.
 *
 * @summary a missing video file shows the message and takes the controls away
 */
export const ErrorBrokenFile = meta.story({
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

/**
 * Holds the spinner at its first angle, with the bar faded and no focus ring, so the picture is
 * the same every run, then compares the approved look and lets the spinner turn again.
 */
async function expectLoadingScreenshot(canvasElement: HTMLElement, name: string) {
  const { root } = parts(canvasElement)
  ;(document.activeElement as HTMLElement | null)?.blur()
  await waitFor(() => expect(root).toHaveAttribute('data-faded', 'true'), { timeout: 4000 })
  const bar = root.querySelector<HTMLElement>('button')!.parentElement!
  await atRest(bar)
  await waitFor(() => expect(getComputedStyle(bar).opacity).toBe('0'))
  const turns = spinnerOf(canvasElement)!
    .querySelector('svg')!
    .getAnimations()
    .filter((animation) => animation instanceof CSSAnimation)
  for (const animation of turns) {
    animation.pause()
    animation.currentTime = 0
  }
  await new Promise((resolve) => setTimeout(resolve, 500))
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  try {
    await expectApprovedLook(canvasElement, name, { forcedStates: false })
  } finally {
    for (const animation of turns) animation.play()
  }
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
    await expectLoadingScreenshot(canvasElement, 'video-loading')
  },
})

/**
 * The same state on a tall clip, which is the shape a phone shows. The spinner stays 64 pixels
 * and centred.
 *
 * @summary the loading spinner over a tall clip
 */
export const LoadingPortrait = meta.story({
  render: () => (
    <VideoFrame maxHeight={540} ratio="9-16" width={588}>
      <VideoPlayer initialMuted label="Sample clip" poster={sampleVideo('9-16').poster} />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    await startWithoutSource(canvas, canvasElement, userEvent)
    await expectSpinnerLook(canvasElement)
    await expectLoadingScreenshot(canvasElement, 'video-loading-portrait')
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

/**
 * A click on the picture moves focus into the player, so the keys work at once: K pauses and
 * plays what the click paused.
 *
 * @summary a click on the picture, then a key
 */
export const KeyboardAfterPictureClick = meta.story({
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
 * A real mouse over the progress bar shows the preview above the pointer, and a drag keeps it
 * until the button is let go off the bar. The bar stays up while the pointer is on it.
 *
 * @summary the preview follows a real mouse over and along the bar
 */
export const PreviewHoverAndDrag = meta.story({
  render: () => (
    <VideoFrame ratio="16-9" width={588}>
      <PreviewClip />
    </VideoFrame>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    if (!('__vitest_browser__' in globalThis) || !matchMedia('(hover: hover)').matches) return
    const { userEvent: mouse } = await import('vitest/browser')
    const { frame, root, video } = parts(canvasElement)
    await loaded(video)
    await userEvent.click(canvas.getByRole('button', { name: 'Play' }))
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
    video.pause()
    const seek = canvas.getByRole('slider', { name: 'Seek' })
    const box = () => canvasElement.querySelector<HTMLElement>('[data-preview]')!
    await expect(box()).not.toBeVisible()
    const bar = seek.getBoundingClientRect()
    const along = (share: number) => 9 + share * (bar.width - 18)
    await mouse.hover(seek, { position: { x: along(0.25), y: bar.height / 2 } })
    await waitFor(() => expect(box()).toBeVisible())
    await expect(box().querySelector('[data-preview-time]')).toHaveTextContent(/^0:0[0-9]$/)
    await expect(root).toHaveAttribute('data-faded', 'false')
    const first = box().getBoundingClientRect()
    await mouse.hover(seek, { position: { x: along(0.75), y: bar.height / 2 } })
    await waitFor(() =>
      expect(box().getBoundingClientRect().left).toBeGreaterThan(first.left + 100),
    )
    const preview = box().querySelector('video')
    if (preview)
      await waitFor(() => expect(preview.readyState).toBeGreaterThan(1), { timeout: 8000 })

    // A drag that ends over the picture, off the bar, takes the preview away.
    await mouse.dragAndDrop(seek, video, {
      sourcePosition: { x: along(0.5), y: bar.height / 2 },
      targetPosition: { x: frame.getBoundingClientRect().width - 20, y: 20 },
    })
    await waitFor(() => expect(box()).not.toBeVisible())
    await mouse.unhover(frame)
  },
})
