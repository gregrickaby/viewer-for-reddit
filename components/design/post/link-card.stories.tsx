import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { LinkCard } from '@/components/design/post/link-card'
import { sampleAvatar, sampleImage, sampleVideo } from '@/components/design/story/sample-media'

const logo = new URL('../../../app/icon.png', import.meta.url).href
// The font the card route draws with.
const font = new URL('../../../assets/fonts/RedditSans-Bold.ttf', import.meta.url).href

const meta = preview.meta({
  title: 'Molecules/Link card',
  component: LinkCard,
  args: {
    community: 'aww',
    communityIcon: sampleAvatar(1),
    isVideo: false,
    logo,
    numComments: 224,
    picture: sampleImage('4-3').src,
    score: 13_000,
    title: 'Our puppy waits on the deck every evening until everyone is home',
  },
  decorators: [
    // The card is drawn at full size, so it's shown smaller here.
    (Story) => (
      <div style={{ zoom: 0.25 }}>
        <style>{`@font-face { font-family: 'Reddit Sans'; font-weight: 700; src: url('${font}'); }`}</style>
        <Story />
      </div>
    ),
  ],
})

/** @summary a post with a picture that is wider than it is tall */
export const Picture = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByText('r/aww')).toBeVisible()
    await expect(canvas.getByText('13K')).toBeVisible()
    await expect(canvas.getByText('224 comments')).toBeVisible()
    await expect(canvas.queryByTestId('play')).toBeNull()
  },
})

/** @summary a tall picture with dark sides */
export const TallPicture = meta.story({
  args: { picture: sampleImage('9-16').src },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('r/aww')).toBeVisible()
    await expect(canvas.queryByRole('heading')).toBeNull()
  },
})

/** @summary a video's still picture with a play button */
export const Video = meta.story({
  args: { isVideo: true, picture: sampleVideo('9-16').poster },
  play: async ({ canvas }) => {
    await expect(canvas.getByTestId('play')).toBeVisible()
  },
})

/** @summary a post with no picture, which shows its title */
export const TextPost = meta.story({
  args: {
    community: 'AskReddit',
    communityIcon: sampleAvatar(2),
    picture: null,
    title: 'What small habit made your mornings better?',
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('What small habit made your mornings better?')).toBeVisible()
  },
})

/** @summary a spoiler: the title in place of the picture */
export const Spoiler = meta.story({
  args: {
    community: 'television',
    communityIcon: null,
    picture: null,
    score: 4200,
    title: 'The last scene of the finale, explained',
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('The last scene of the finale, explained')).toBeVisible()
    await expect(canvas.getByText('4.2K')).toBeVisible()
  },
})

/** @summary a post whose votes the community hides, with a bullet for the count */
export const HiddenVotes = meta.story({
  args: { score: null },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('•')).toBeVisible()
    await expect(canvas.queryByText('13K')).toBeNull()
  },
})

/** @summary a long title and community name, cut off with an ellipsis */
export const LongTitle = meta.story({
  args: {
    community: 'BuyItForLifeWoodworking',
    numComments: 12_400,
    picture: null,
    score: 98_700,
    title:
      "I spent three years restoring my grandfather's workbench from reclaimed oak, and here is everything I learned about planes, chisels, glue and patience, including why you should never trust a board that looks flat until you have checked it twice with a straightedge",
  },
  play: async ({ canvas }) => {
    const title = canvas.getByText(/reclaimed oak/)
    await expect(title.scrollHeight).toBeGreaterThan(title.clientHeight)
  },
})

/** @summary the 1200x630 shape */
export const Wide = meta.story({
  args: { shape: 'wide' },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('224 comments')).toBeVisible()
  },
})
