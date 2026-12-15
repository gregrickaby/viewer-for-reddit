import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Action } from '@/components/design/action'
import { PostCard } from '@/components/design/post-card'
import { pressKey } from '@/components/design/story/play'
import {
  SAMPLE_CAPTIONS,
  sampleAvatar,
  sampleVideo,
  type RatioKey,
} from '@/components/design/story/sample-media'
import { VideoFrame } from '@/components/design/story/video-frame'
import { VideoPlayer } from '@/components/design/video-player'
import { VotePost } from '@/components/design/vote'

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

const meta = preview.meta({
  title: 'Components/Video player',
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
    await waitFor(() => expect(getComputedStyle(pause.parentElement!).opacity).toBe('0'))
    await expect(canvas.getByRole('button', { name: 'Unmute' })).toBeVisible()
    // A move brings the bar back.
    await userEvent.hover(video)
    await waitFor(() => expect(root).toHaveAttribute('data-faded', 'false'))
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
    await waitFor(() => expect(video.paused).toBe(false), { timeout: 5000 })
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
