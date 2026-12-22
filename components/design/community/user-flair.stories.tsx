import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { UserFlair, UserFlairForm } from '@/components/design/community/user-flair'
import { openMenu } from '@/components/design/story/menu-play'
import { sampleAvatar } from '@/components/design/story/sample-media'

const choices = [
  { id: 'fern', text: 'Fern fan', editable: false },
  { id: 'moss', text: 'Moss keeper', editable: false },
  { id: 'own', text: 'Write your own', editable: true },
]

function form(props: Partial<Parameters<typeof UserFlairForm>[0]> = {}) {
  return (
    <UserFlairForm
      choices={choices}
      current={{ id: 'fern', text: 'Fern fan' }}
      onApply={fn()}
      onClear={fn()}
      status="ready"
      {...props}
    />
  )
}

const meta = preview.meta({
  title: 'Molecules/User flair',
  component: UserFlair,
  args: {
    avatar: sampleAvatar(1),
    children: form(),
    editable: true,
    flair: {
      backgroundColor: '#ffd635',
      parts: [{ kind: 'text', text: 'Fern fan' }],
      textColor: 'dark',
    },
    onEdit: fn(),
    panelId: 'user-flair-story',
    username: 'fern_keeper',
  },
  decorators: [
    (Story) => (
      <div style={{ inlineSize: 284 }}>
        <Story />
      </div>
    ),
  ],
})

/** @summary the reader's name and flair, with the pencil */
export const WithFlair = meta.story({
  name: 'With flair',
  play: async ({ canvas }) => {
    await expect(canvas.getByText('u/fern_keeper')).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Edit user flair' })).toBeVisible()
  },
})

/** @summary a reader with no flair here yet */
export const NoFlair = meta.story({
  name: 'No flair',
  args: { flair: null },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-flair]')).toBeNull()
  },
})

/** @summary the panel of flairs, with a field for one that takes your own words */
export const Choices = meta.story({
  args: { children: form({ current: { id: 'own', text: 'Frond counter' } }) },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Apply' })).toBeVisible())
    await expect(canvas.getByRole('button', { name: 'Clear Flair' })).toBeVisible()
  },
})

/** @summary the panel while the flairs are read */
export const Loading = meta.story({
  args: { children: form({ status: 'loading' }) },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    await waitFor(() => expect(canvas.getByRole('status')).toBeVisible())
  },
})

/** @summary a sign-in from before the flair permission */
export const SignInAgain = meta.story({
  name: 'Sign in again',
  args: {
    children: form({ status: 'sign-in', signInHref: '/api/auth/login?next=%2Fr%2Fferns' }),
  },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    await waitFor(() => expect(canvas.getByRole('link', { name: 'Sign in again' })).toBeVisible())
  },
})

/** @summary a sign-in that has ended */
export const SignedOut = meta.story({
  name: 'Signed out',
  args: {
    children: form({ status: 'signed-out', signInHref: '/api/auth/login?next=%2Fr%2Fferns' }),
  },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    await waitFor(() => expect(canvas.getByText(/Your sign-in has ended/)).toBeVisible())
  },
})

/** @summary a change Reddit refused */
export const Refused = meta.story({
  args: { children: form({ error: "Reddit doesn't allow that here." }) },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    await waitFor(() => expect(canvas.getByRole('alert')).toBeVisible())
  },
})

/** @summary a change on its way: the form is busy and its buttons are off */
export const Saving = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { children: form({ pending: true }) },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    const apply = canvas.getByRole('button', { name: 'Apply' })
    await waitFor(() => expect(apply).toBeVisible())
    await expect(apply).toBeDisabled()
    await expect(apply.closest('form')).toHaveAttribute('aria-busy', 'true')
  },
})

/** @summary flairs that couldn't be read, or none to pick */
export const Unavailable = meta.story({
  tags: ['!dev', '!autodocs', '!manifest'],
  args: { children: form({ status: 'unavailable' }) },
  play: async ({ canvas, canvasElement }) => {
    await openMenu(canvasElement)
    await waitFor(() => expect(canvas.getByRole('alert')).toBeVisible())
  },
})
