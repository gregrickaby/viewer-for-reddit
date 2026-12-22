import type { ReactNode } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { EmbedPreview, type EmbedPlayer } from '@/components/design/post/embed-preview'
import { AUDIO, REDGIFS, YOUTUBE } from '@/components/design/story/embed-players'
import {
  boxOf,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
  interact,
  withMoves,
  atRest,
} from '@/components/design/story/play'
import type { Check } from '@/components/design/story/post-card-kit'
import { Remountable, remountStory } from '@/components/design/story/remount'
import { sampleBigBuckBunny } from '@/components/design/story/sample-media'

const meta = preview.meta({
  title: 'Molecules/Embed',
  component: EmbedPreview,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 588 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    badge: YOUTUBE.badge,
    cover: sampleBigBuckBunny().src,
    href: YOUTUBE.href,
    label: YOUTUBE.label,
    player: YOUTUBE.player,
  },
})

/**
 * A 16:9 embed, as YouTube posts show (Big Buck Bunny). The badge is dark gray at rest and red while the box is
 * hovered or the link has focus. A plain click loads the player and moves focus into it. It sits
 * over a post link in a wrapper with `pointer-events: none`, and the player still takes clicks.
 *
 * @summary the 16:9 embed preview with its play badge
 */
export const Embed = meta.story({
  render: (args) => (
    // Inside a post card the media box has `pointer-events: none` over the card's link; the
    // preview and the player take clicks back.
    <div style={{ position: 'relative' }}>
      <a
        aria-label="Open the post"
        href="#post"
        onClick={(event) => event.preventDefault()}
        style={{ position: 'absolute', inset: 0 }}
      />
      <div style={{ pointerEvents: 'none', position: 'relative' }}>
        <Remountable>
          <EmbedPreview {...args} />
        </Remountable>
      </div>
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const link = canvas.getByRole('link', { name: 'Play video: Big Buck Bunny' })
    await expect(link).toHaveAttribute('href', YOUTUBE.href)
    await expectTapArea(link)
    await expectApprovedLook(canvasElement, 'embed-rest', { forcedStates: false })
    await expect(canvasElement.querySelector('svg[viewBox="0 0 68 48"]')).not.toBeNull()
    const body = canvasElement.querySelector<SVGPathElement>('svg path')!
    await expect(getComputedStyle(body).fill).toBe('rgb(54, 54, 54)')
    if (await hoverWithMouse(link)) {
      await atRest(body)
      await waitFor(() => expect(getComputedStyle(body).fill).toBe('rgb(255, 0, 0)'))
      await expectApprovedLook(canvasElement, 'embed-hover', { forcedStates: false })
    }
    await interact(async () => {
      await userEvent.click(link)
      const frame = await waitFor(() => {
        const found = canvasElement.querySelector('iframe')
        if (!found) throw new Error('The player has not loaded')
        return found
      })
      await expect(frame).toHaveAccessibleName(YOUTUBE.player.title)
      await expect(frame.getAttribute('src')).toBe(YOUTUBE.player.src)
      await expect(frame.getAttribute('allow')).toBe(YOUTUBE.player.allow)
      await expect(frame.getAttribute('sandbox')).toBe(YOUTUBE.player.sandbox)
      await expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin')
      await expect(document.activeElement).toBe(frame)
      const { left, top, width, height } = frame.getBoundingClientRect()
      await expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(frame)
      await expect(boxOf(frame)).toEqual(boxOf(frame.parentElement!))

      // The story rests on the preview with its badge, not on the loaded player.
      remountStory()
      await waitFor(() => expect(canvasElement.querySelector('iframe')).toBeNull())
      await expect(canvas.getByRole('link', { name: 'Play video: Big Buck Bunny' })).toBeVisible()
    })
    ;(document.activeElement as HTMLElement | null)?.blur()
  },
})

/** The play runs here, out of the sidebar, so the story above never leaves the preview it is named for. */
export const EmbedPlays = Embed.extend({
  name: 'Embed plays in place',
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await Embed.input.play?.(context)
  }),
})

/**
 * A portrait clip's embed. The box takes the clip's shape, capped at 540px high, with the
 * play button of the Video preview instead of YouTube's badge, so another provider's player drops
 * in without a new box. This one is a Redgifs clip.
 *
 * @summary a tall embed box with the play button
 */
export const Portrait = meta.story({
  args: {
    aspectRatio: 1080 / 1920,
    badge: REDGIFS.badge,
    cover: REDGIFS.poster,
    href: REDGIFS.href,
    label: 'Redgifs clip',
    player: REDGIFS.player,
  },
  play: async ({ canvas, canvasElement }) => {
    const box = canvasElement.querySelector('div > div')!
    await waitFor(() => expect(boxOf(box).height).toBe(540))
    await expect(canvasElement.querySelector('svg[viewBox="0 0 68 48"]')).toBeNull()
    await expect(canvas.getByRole('link', { name: 'Play video: Redgifs clip' })).toBeVisible()
  },
})

type AudioContext = Pick<Parameters<Check>[0], 'canvas' | 'canvasElement' | 'userEvent'> & {
  args: { height?: number; href?: string; label?: string; player?: EmbedPlayer }
}

/** The preview rests with no player; in the hidden twins a press loads a blank page in its place. */
async function playAudio({ args, canvas, canvasElement, userEvent }: AudioContext) {
  const name = `Play audio: ${args.label}`
  const link = canvas.getByRole('link', { name })
  await expect(link).toHaveAttribute('href', args.href)
  await expect(boxOf(link.parentElement!).height).toBe(args.height)
  await expectTapArea(link)
  await expect(canvasElement.querySelector('iframe')).toBeNull()
  await interact(async () => {
    await userEvent.click(link)
    const frame = await waitFor(() => {
      const found = canvasElement.querySelector('iframe')
      if (!found) throw new Error('The player has not loaded')
      return found
    })
    await expect(frame).toHaveAccessibleName(args.player!.title)
    await expect(frame.getAttribute('src')).toBe(args.player!.src)
    await expect(frame.getAttribute('allow')).toBe(args.player!.allow)
    await expect(frame.getAttribute('sandbox')).toBe(args.player!.sandbox)
    await expect(document.activeElement).toBe(frame)
    await expect(boxOf(frame).height).toBe(args.height)
    remountStory()
    await waitFor(() => expect(canvasElement.querySelector('iframe')).toBeNull())
  })
}

/** The twins load a blank page, never the provider's player. */
function blank(player: EmbedPlayer): EmbedPlayer {
  return { ...player, src: 'about:blank' }
}

const remountable = [
  (Story: () => ReactNode) => (
    <Remountable>
      <Story />
    </Remountable>
  ),
]

/**
 * A Spotify track: the box is the player's own 152px, with the play button over Reddit's picture.
 * Nothing is requested from Spotify before the press.
 *
 * @summary a 152px audio player's preview
 */
export const SpotifyTrack = meta.story({
  args: { ...AUDIO.spotifyTrack, badge: 'play' },
  decorators: remountable,
  play: playAudio,
})

/**
 * A Spotify album, playlist or show, whose player is 352px high.
 *
 * @summary a 352px audio player's preview
 */
export const SpotifyAlbum = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { ...AUDIO.spotifyAlbum, badge: 'play' },
  decorators: remountable,
  play: playAudio,
})

/**
 * A SoundCloud track, whose player is 166px high.
 *
 * @summary a 166px audio player's preview
 */
export const SoundCloud = meta.story({
  args: { ...AUDIO.soundcloud, badge: 'play' },
  decorators: remountable,
  play: playAudio,
})

export const SpotifyTrackPlays = SpotifyTrack.extend({
  name: 'Spotify track plays in place',
  args: { player: blank(AUDIO.spotifyTrack.player) },
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await playAudio(context)
  }),
})

export const SpotifyAlbumPlays = SpotifyAlbum.extend({
  name: 'Spotify album plays in place',
  args: { player: blank(AUDIO.spotifyAlbum.player) },
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await playAudio(context)
  }),
})

export const SoundCloudPlays = SoundCloud.extend({
  name: 'SoundCloud plays in place',
  args: { player: blank(AUDIO.soundcloud.player) },
  tags: ['!dev', '!autodocs', '!manifest'],
  play: withMoves(async (context) => {
    await playAudio(context)
  }),
})
