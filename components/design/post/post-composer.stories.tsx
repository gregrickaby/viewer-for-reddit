import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { CommunityPicker } from '@/components/design/post/community-picker'
import { FlairPicker } from '@/components/design/post/flair-picker'
import { MediaPicker } from '@/components/design/post/media-picker'
import { PostComposer } from '@/components/design/post/post-composer'
import { expectTapArea } from '@/components/design/story/play'

const meta = preview.meta({
  title: 'Organisms/Post composer',
  component: PostComposer,
  args: {
    action: '#',
    sr: 'Photography',
    onSubmit: fn((event) => event.preventDefault()),
    picker: (
      <CommunityPicker
        communities={[{ name: 'Photography', icon: null }]}
        id="story-composer-picker"
        selected={{ name: 'Photography', icon: null }}
      />
    ),
  },
})

const filled = {
  sr: 'Photography',
  title: 'Morning fog over the river',
  url: '',
  text: 'Taken from the footbridge at seven.',
  nsfw: false,
  spoiler: true,
}

/** @summary an empty form */
export const Empty = meta.story({
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('textbox', { name: /^Title/ }), 'Hello')
    await expectTapArea(canvas.getByText('Add tags'))
    await userEvent.click(canvas.getByText('Add tags'))
    await userEvent.click(canvas.getByRole('checkbox', { name: /Spoiler/ }))
    await expect(canvas.getByRole('checkbox', { name: /Spoiler/ })).toBeChecked()
    await userEvent.click(canvas.getByRole('button', { name: 'Post' }))
    await expect(args.onSubmit).toHaveBeenCalled()
  },
})

/** @summary Reddit's refusal at the title, with what was typed kept */
export const Refused = meta.story({
  args: { values: filled, error: { field: 'title', message: 'Titles need a tag.' } },
  play: async ({ canvas }) => {
    const title = canvas.getByRole('textbox', { name: /^Title/ })
    await expect(title).toHaveValue(filled.title)
    await expect(title).toHaveAttribute('aria-invalid', 'true')
    await expect(title).toHaveAccessibleDescription(/Titles need a tag/)
  },
})

/** @summary a refusal that belongs to no field, such as a rate limit */
export const RateLimited = meta.story({
  name: 'Rate limited',
  args: {
    values: filled,
    error: { field: null, message: "You're doing that too much. Try again in 9 minutes." },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent('9 minutes')
  },
})

/** @summary while the post is on its way */
export const Posting = meta.story({
  args: { values: filled, pending: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Posting…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  },
})

/** @summary a community that takes text posts only */
export const TextOnly = meta.story({
  name: 'Text only',
  args: { links: false, body: 'required' },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('textbox', { name: /Link URL/ })).toBeNull()
    await expect(canvas.getByRole('textbox', { name: /^Body text/ })).toBeRequired()
  },
})

/** @summary a community that takes links only */
export const LinksOnly = meta.story({
  name: 'Links only',
  args: { body: 'none' },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('textbox', { name: /Body text/ })).toBeNull()
    await expect(canvas.getByRole('textbox', { name: /Link URL/ })).toBeRequired()
  },
})

/** @summary the tabs, open on Images & Video, with the flair button beside the tags */
export const Files = meta.story({
  args: {
    initialTab: 'media',
    flair: <FlairPicker choices={[]} id="story-composer-flair" />,
    media: (
      <MediaPicker
        accept="image/png"
        items={[]}
        onAdd={fn()}
        onCaption={fn()}
        onMove={fn()}
        onPoster={fn()}
        onRemove={fn()}
        onRetry={fn()}
      />
    ),
  },
  play: async ({ canvas, userEvent }) => {
    const media = canvas.getByRole('tab', { name: 'Images & Video' })
    await expect(media).toHaveAttribute('aria-selected', 'true')
    await expect(canvas.queryByRole('textbox', { name: /Link URL/ })).toBeNull()
    await userEvent.click(canvas.getByRole('tab', { name: 'Link' }))
    await expect(canvas.getByRole('textbox', { name: /Link URL/ })).toBeVisible()
    await userEvent.click(media)
    await expect(canvas.getByRole('button', { name: 'Add images or video' })).toBeVisible()
  },
})
