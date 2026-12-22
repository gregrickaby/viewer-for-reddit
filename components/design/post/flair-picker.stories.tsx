import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { FlairPicker } from '@/components/design/post/flair-picker'
import { openMenu } from '@/components/design/story/menu-play'
import { TEST_PICTURE } from '@/components/design/story/test-picture'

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

const MANY = Array.from({ length: 16 }, (_, index) => ({
  id: `flair-${index}`,
  text: `Flair ${index + 1}`,
  editable: false,
}))

/** @summary more flair than fits: the list scrolls above the Done button */
export const Long = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { choices: MANY },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    const done = canvas.getByRole('button', { name: 'Done' })
    const list = canvas.getByRole('group', { name: 'Flair' }).parentElement!
    await waitFor(() => expect(done).toBeVisible())
    const last = canvas.getByRole('radio', { name: 'Flair 16' })
    last.scrollIntoView({ block: 'end' })
    const footer = done.parentElement!.getBoundingClientRect()
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    await expect(list.getBoundingClientRect().bottom).toBeLessThanOrEqual(footer.top + 1)
    await expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(footer.top + 1)
    // A press just above the button lands on the list, and one on the footer never does.
    const covered = document.elementFromPoint(footer.left + 8, footer.top + 4)
    await expect(list.contains(covered)).toBe(false)
  },
})

/** @summary flair with the community's emoji */
export const Emoji = meta.story({
  args: {
    choices: [
      {
        id: 'fix',
        text: ':gold: Workaround',
        editable: false,
        parts: [
          { kind: 'emoji', name: 'gold', src: TEST_PICTURE },
          { kind: 'text', text: ' Workaround' },
        ],
      },
    ],
    defaultValue: 'fix',
  },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    await waitFor(() => expect(canvas.getByRole('radio', { name: 'Workaround' })).toBeVisible())
  },
})
