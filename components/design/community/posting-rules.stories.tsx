import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostingRules } from '@/components/design/community/posting-rules'

const meta = preview.meta({
  title: 'Molecules/Posting rules',
  component: PostingRules,
  args: {
    name: 'Photography',
    title: 'Photos and the people who take them',
    rules: [
      { name: 'Be kind', description: <p>Critique the picture, not the person.</p> },
      { name: 'Say how you took it' },
    ],
  },
})

/** @summary numbered rules, one with more to read */
export const Default = meta.story({
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('complementary', { name: 'r/Photography rules' })).toBeVisible()
    await userEvent.click(canvas.getByText('Be kind'))
    await expect(canvas.getByText('Critique the picture, not the person.')).toBeVisible()
  },
})
