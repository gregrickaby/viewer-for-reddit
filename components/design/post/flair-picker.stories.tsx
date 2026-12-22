import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { FlairPicker } from '@/components/design/post/flair-picker'
import { openMenu } from '@/components/design/story/menu-play'

const meta = preview.meta({
  title: 'Molecules/Flair picker',
  component: FlairPicker,
  args: {
    id: 'flair-story',
    choices: [
      { id: 'news', text: 'News', editable: false },
      { id: 'highlight', text: 'Highlight', editable: false },
      { id: 'other', text: 'Something else', editable: true },
    ],
  },
})

/** @summary the button before flair is picked */
export const Closed = meta.story({
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Add flair' })).toBeVisible()
  },
})

/** @summary the panel of choices, with a field for a flair that takes your own words */
export const Open = meta.story({
  args: { defaultValue: 'other' },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    await waitFor(() => expect(canvas.getByRole('radio', { name: 'No flair' })).toBeVisible())
    await expect(canvas.getByRole('textbox', { name: 'Flair text' })).toHaveValue('Something else')
  },
})

/** @summary a community that takes no post without flair, after a try without one */
export const Required = meta.story({
  args: { required: true, error: 'This community requires post flair. Pick one.' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Add flair (required)' })).toBeVisible()
    await expect(canvas.getByRole('alert')).toBeVisible()
  },
})

/** @summary a sign-in from before the flair permission */
export const SignInAgain = meta.story({
  name: 'Sign in again',
  args: {
    choices: [],
    signInHref: '/api/auth/login?next=%2Fr%2Fpics%2Fsubmit',
    status: 'sign-in',
  },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    await waitFor(() => expect(canvas.getByRole('link', { name: 'Sign in again' })).toBeVisible())
  },
})
