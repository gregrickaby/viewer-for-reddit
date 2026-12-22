import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { VideoControls } from '@/components/design/media/video-controls'
import { boxOf, expectApprovedLook, isCoarsePointer } from '@/components/design/story/play'
import { sampleVideo, type RatioKey } from '@/components/design/story/sample-media'
import { Still, VideoFrame } from '@/components/design/story/video-frame'

const BLACK = 'rgb(0, 0, 0)'
const WHITE = 'rgb(255, 255, 255)'

const meta = preview.meta({
  title: 'Molecules/Video preview',
  component: VideoControls,
  args: {
    bigPlay: false,
    currentTime: 1,
    duration: 3,
    fullscreen: false,
    idle: false,
    muted: false,
    onFullscreenToggle: fn(),
    onMuteToggle: fn(),
    onPlayToggle: fn(),
    onSeek: fn(),
    onVolumeChange: fn(),
    status: 'paused',
    volume: 0.25,
    volumeOpen: false,
  },
})

interface FrameProps {
  maxHeight?: number
  preview?: string
  ratio: RatioKey
  width: number
}

/** A still picture with the controls over it, and a preview file for the bar when one is given. */
function Frame({ maxHeight, preview: file, ratio, width }: FrameProps) {
  return (
    <VideoFrame maxHeight={maxHeight} ratio={ratio} width={width}>
      <Still ratio={ratio} />
      <VideoControls
        bigPlay={false}
        currentTime={1}
        duration={3}
        fullscreen={false}
        idle={false}
        muted={false}
        onFullscreenToggle={() => {}}
        onMuteToggle={() => {}}
        onPlayToggle={() => {}}
        onSeek={() => {}}
        onVolumeChange={() => {}}
        preview={file}
        status="paused"
        volume={0.25}
        volumeOpen={false}
      />
    </VideoFrame>
  )
}

function frames(count: number) {
  return new Promise<void>((resolve) => {
    const next = (left: number) =>
      requestAnimationFrame(() => (left > 1 ? next(left - 1) : resolve()))
    next(count)
  })
}

/** Waits for a quiet page: nothing focused, every still decoded and the fades done, then compares the approved look. */
async function expectPreviewLook(canvasElement: HTMLElement, name: string) {
  ;(document.activeElement as HTMLElement | null)?.blur()
  const images = [...canvasElement.querySelectorAll('img')]
  await waitFor(() =>
    expect(images.every((img) => img.complete && img.naturalWidth > 0)).toBe(true),
  )
  await Promise.all(images.map((img) => img.decode()))
  await new Promise((resolve) => setTimeout(resolve, 500))
  await frames(2)
  await expectApprovedLook(canvasElement, name, { forcedStates: false })
}

/** Moves a mouse pointer over the progress bar, `share` of the way along its track. */
async function aim(canvasElement: HTMLElement, share: number) {
  const seek = canvasElement.querySelector<HTMLInputElement>('input[aria-label="Seek"]')!
  const bar = seek.getBoundingClientRect()
  const x = bar.left + 9 + share * (bar.width - 18)
  seek.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      clientX: x,
      clientY: bar.top + bar.height / 2,
      pointerType: 'mouse',
    }),
  )
  await waitFor(() => expect(parts(canvasElement).box).toBeVisible())
  return x
}

function parts(canvasElement: HTMLElement) {
  return {
    box: canvasElement.querySelector<HTMLElement>('[data-preview]')!,
    chip: canvasElement.querySelector<HTMLElement>('[data-preview-time]')!,
    frame: canvasElement.querySelector<HTMLElement>('[data-frame]')!,
    video: canvasElement.querySelector<HTMLVideoElement>('[data-preview] video'),
  }
}

/** Waits until the preview shows the frame at the pointed time, so a screenshot sees the picture. */
async function settled(canvasElement: HTMLElement, time: number) {
  const { video } = parts(canvasElement)
  if (!video) return
  await waitFor(
    () => {
      expect(video).toBeVisible()
      expect(video.readyState).toBeGreaterThan(1)
      expect(video.seeking).toBe(false)
      expect(Math.abs(video.currentTime - time)).toBeLessThan(0.05)
    },
    { timeout: 8000 },
  )
  await frames(3)
}

/** The time chip: 14px semibold white on black at 55%, 4px radius, 4px inline padding. */
async function expectChipLook(chip: HTMLElement) {
  const style = getComputedStyle(chip)
  await expect(style.fontSize).toBe('14px')
  await expect(style.fontWeight).toBe('600')
  await expect(style.color).toBe(WHITE)
  await expect(style.backgroundColor).toMatch(
    /^(rgba\(0, 0, 0, 0\.55\)|color\(srgb 0 0 0 \/ 0\.55\))$/,
  )
  await expect(style.borderRadius).toBe('4px')
  await expect(style.paddingInline).toBe('4px')
}

/** The video: 130 wide, at most 130 tall, black, 8px radius, no border, 4px above the chip. */
async function expectVideoLook(video: HTMLVideoElement) {
  const style = getComputedStyle(video)
  const box = video.getBoundingClientRect()
  await expect(Math.round(box.width)).toBe(130)
  await expect(box.height).toBeLessThanOrEqual(130.5)
  await expect(style.backgroundColor).toBe(BLACK)
  await expect(style.borderRadius).toBe('8px')
  await expect(style.borderTopWidth).toBe('0px')
  await expect(style.marginBottom).toBe('4px')
  await expect(video.muted).toBe(true)
}

/** Where the box sits: 75px above the bottom edge, 48px above the track, never touched by the pointer, hidden from screen readers. */
async function expectBoxPlace(box: HTMLElement, frame: HTMLElement) {
  const around = frame.getBoundingClientRect()
  const inside = box.getBoundingClientRect()
  await expect(Math.abs(around.bottom - 75 - inside.bottom)).toBeLessThan(1)
  await expect(inside.left).toBeGreaterThanOrEqual(around.left - 0.5)
  await expect(inside.right).toBeLessThanOrEqual(around.right + 0.5)
  await expect(getComputedStyle(box).pointerEvents).toBe('none')
  await expect(box).toHaveAttribute('aria-hidden', 'true')
}

/**
 * Plays the story's check only where a mouse can hover: a touch-only screen has no preview.
 * Returns whether the preview is there to look at.
 */
async function hasPreview(canvasElement: HTMLElement) {
  if (!isCoarsePointer()) return true
  const seek = canvasElement.querySelector<HTMLInputElement>('input[aria-label="Seek"]')!
  const bar = seek.getBoundingClientRect()
  seek.dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      clientX: bar.left + bar.width / 2,
      clientY: bar.top + bar.height / 2,
      pointerType: 'mouse',
    }),
  )
  await frames(3)
  await expect(getComputedStyle(parts(canvasElement).box).display).toBe('none')
  return false
}

/**
 * The pointer is on the middle of the progress bar. The preview sits 48px above the track, its bottom
 * edge, centered on the pointer: the frame at that time in a 130px wide black box with 8px
 * corners, and under it the time on a black chip at 55%. A touch screen has no preview.
 *
 * @summary the preview over the middle of the bar, with its frame and time
 */
export const PreviewMiddle = meta.story({
  render: () => <Frame preview={sampleVideo('16-9').src} ratio="16-9" width={588} />,
  play: async ({ canvasElement }) => {
    if (!(await hasPreview(canvasElement))) return
    const x = await aim(canvasElement, 0.5)
    const { box, chip, frame, video } = parts(canvasElement)
    await expect(box).toBeVisible()
    await expect(chip).toHaveTextContent('0:01')
    await settled(canvasElement, 1.5)
    await expect(Math.abs(box.getBoundingClientRect().left + box.offsetWidth / 2 - x)).toBeLessThan(
      1,
    )
    await expectBoxPlace(box, frame)
    await expectChipLook(chip)
    await expectVideoLook(video!)
    await expect(Math.round(boxOf(video!).height)).toBe(73)
    await expect(canvasElement.querySelector('input[aria-label="Seek"]')).toBeVisible()
    await expectPreviewLook(canvasElement, 'video-preview-middle')
  },
})

/**
 * The pointer is at the left end of the bar. The preview stays inside the player.
 *
 * @summary the preview at the left end of the bar, kept inside the player
 */
export const PreviewLeftEnd = meta.story({
  render: () => <Frame preview={sampleVideo('16-9').src} ratio="16-9" width={588} />,
  play: async ({ canvasElement }) => {
    if (!(await hasPreview(canvasElement))) return
    await aim(canvasElement, 0)
    const { box, chip, frame, video } = parts(canvasElement)
    await expect(chip).toHaveTextContent('0:00')
    await settled(canvasElement, 0)
    await expectBoxPlace(box, frame)
    await expect(
      Math.abs(box.getBoundingClientRect().left - frame.getBoundingClientRect().left),
    ).toBeLessThan(1)
    await expectVideoLook(video!)
    await expectPreviewLook(canvasElement, 'video-preview-leftend')
  },
})

/**
 * The pointer is at the right end of the bar. The volume, fullscreen and time sit between it and
 * the player's edge, so the preview stays whole, centered on the pointer.
 *
 * @summary the preview at the right end of the bar
 */
export const PreviewRightEnd = meta.story({
  render: () => <Frame preview={sampleVideo('16-9').src} ratio="16-9" width={588} />,
  play: async ({ canvasElement }) => {
    if (!(await hasPreview(canvasElement))) return
    const x = await aim(canvasElement, 1)
    const { box, chip, frame, video } = parts(canvasElement)
    await expect(chip).toHaveTextContent('0:03')
    await settled(canvasElement, 3)
    await expectBoxPlace(box, frame)
    await expect(Math.abs(box.getBoundingClientRect().left + box.offsetWidth / 2 - x)).toBeLessThan(
      1,
    )
    await expectVideoLook(video!)
    await expectPreviewLook(canvasElement, 'video-preview-rightend')
  },
})

/**
 * No preview file: only the time chip, centered on the pointer.
 *
 * @summary the time chip alone, without a preview file
 */
export const PreviewTimeOnly = meta.story({
  render: () => <Frame ratio="16-9" width={588} />,
  play: async ({ canvasElement }) => {
    if (!(await hasPreview(canvasElement))) return
    const x = await aim(canvasElement, 0.5)
    const { box, chip, frame, video } = parts(canvasElement)
    await expect(video).toBeNull()
    await expect(chip).toHaveTextContent('0:01')
    await expect(box).toBeVisible()
    await expect(Math.abs(box.getBoundingClientRect().left + box.offsetWidth / 2 - x)).toBeLessThan(
      1,
    )
    await expectBoxPlace(box, frame)
    await expectChipLook(chip)
    await expectPreviewLook(canvasElement, 'video-preview-timeonly')
  },
})

/**
 * A tall clip keeps its shape: the preview video is 130 wide and at most 130 tall, with bars at the sides.
 *
 * @summary the preview of a portrait clip
 */
export const PreviewPortrait = meta.story({
  render: () => (
    <Frame maxHeight={540} preview={sampleVideo('9-16').src} ratio="9-16" width={300} />
  ),
  play: async ({ canvasElement }) => {
    if (!(await hasPreview(canvasElement))) return
    await aim(canvasElement, 0.5)
    const { box, chip, frame, video } = parts(canvasElement)
    await expect(chip).toHaveTextContent('0:01')
    await settled(canvasElement, 1.5)
    await expectBoxPlace(box, frame)
    await expectVideoLook(video!)
    await expect(video!.videoHeight).toBeGreaterThan(video!.videoWidth)
    await expect(getComputedStyle(video!).objectFit).toBe('contain')
    await expect(Math.round(boxOf(video!).height)).toBe(130)
    await expectPreviewLook(canvasElement, 'video-preview-portrait')
  },
})

/**
 * The preview file is missing. Only the time chip shows, and the player carries on.
 *
 * @summary the time chip alone when the preview file fails
 */
export const PreviewMissingFile = meta.story({
  render: () => <Frame preview={`${sampleVideo('16-9').src}.missing`} ratio="16-9" width={588} />,
  play: async ({ canvasElement }) => {
    if (!(await hasPreview(canvasElement))) return
    await aim(canvasElement, 0.5)
    const { chip } = parts(canvasElement)
    await waitFor(() => expect(parts(canvasElement).video).toBeNull(), { timeout: 8000 })
    await expect(chip).toHaveTextContent('0:01')
    await expect(parts(canvasElement).box).toBeVisible()
    await expect(canvasElement.querySelector('[role="alert"]')).toBeNull()
    await expectPreviewLook(canvasElement, 'video-preview-missingfile')
  },
})
