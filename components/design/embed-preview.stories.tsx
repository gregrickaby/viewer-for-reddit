import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { EmbedPreview, type EmbedPlayer } from '@/components/design/embed-preview'
import {
  boxOf,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
} from '@/components/design/story/play'
import { sampleImage } from '@/components/design/story/sample-media'

/** A local page standing in for a provider's player, so a story never reaches YouTube. */
const PLAYER_PAGE = `<!doctype html><body style="margin:0;display:grid;place-items:center;height:100vh;background:#111;color:#fff;font:16px sans-serif"><button autofocus>Sample player</button>`

const player: EmbedPlayer = {
  allow: 'autoplay; fullscreen; picture-in-picture',
  sandbox: 'allow-scripts allow-same-origin',
  src: `data:text/html,${encodeURIComponent(PLAYER_PAGE)}`,
  title: 'Sample player',
}

const meta = preview.meta({
  title: 'Components/Embed',
  component: EmbedPreview,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 588 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    cover: sampleImage('16-9').src,
    href: 'https://video.example/watch?v=sample',
    label: 'Fjord from a cliff top',
    player,
  },
})

/**
 * A 16:9 embed, as YouTube posts show. The badge is dark gray at rest and red while the box is
 * hovered or the link has focus. A plain click loads the player and moves focus into it. It sits
 * over a post link in a wrapper with `pointer-events: none`, and the player still takes clicks.
 *
 * @summary the 16:9 embed preview with its play badge, then the player after a click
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
        <EmbedPreview {...args} />
      </div>
    </div>
  ),
  play: async ({ canvas, canvasElement, userEvent }) => {
    const link = canvas.getByRole('link', { name: 'Play video: Fjord from a cliff top' })
    await expect(link).toHaveAttribute('href', 'https://video.example/watch?v=sample')
    await expectTapArea(link)
    await expectApprovedLook(canvasElement, 'embed-rest', { forcedStates: false })
    const body = canvasElement.querySelector<SVGPathElement>('svg path')!
    await expect(getComputedStyle(body).fill).toBe('rgb(54, 54, 54)')
    if (await hoverWithMouse(link)) {
      await waitFor(() => expect(getComputedStyle(body).fill).toBe('rgb(255, 0, 0)'))
      await expectApprovedLook(canvasElement, 'embed-hover', { forcedStates: false })
    }
    await userEvent.click(link)
    const frame = await waitFor(() => {
      const found = canvasElement.querySelector('iframe')
      if (!found) throw new Error('The player has not loaded')
      return found
    })
    await expect(frame).toHaveAccessibleName('Sample player')
    await expect(document.activeElement).toBe(frame)
    const { left, top, width, height } = frame.getBoundingClientRect()
    await expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(frame)
  },
})

/**
 * A portrait clip's embed. The box takes the clip's shape, capped at 540px high, with the same
 * badge, so another provider's player (Redgifs, say) drops in without a new box.
 *
 * @summary a tall embed box with the same badge
 */
export const Portrait = meta.story({
  args: { aspectRatio: 9 / 16, cover: sampleImage('9-16').src, label: 'Pug in a blanket' },
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector('div > div')!
    await waitFor(() => expect(boxOf(box).height).toBe(540))
  },
})
