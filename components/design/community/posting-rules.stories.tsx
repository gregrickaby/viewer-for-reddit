import { expect } from 'storybook/test'

import preview from '@/.storybook/preview'
import { PostingRules } from '@/components/design/community/posting-rules'
import { expectTapArea } from '@/components/design/story/play'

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
    await expectTapArea(canvas.getByText('Be kind'))
    await userEvent.click(canvas.getByText('Be kind'))
    await expect(canvas.getByText('Critique the picture, not the person.')).toBeVisible()
  },
})

/** @summary the rules of a profile's community, named as the person */
export const Profile = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { name: 'u_fernfan' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('complementary', { name: 'u/fernfan rules' })).toBeVisible()
  },
})
