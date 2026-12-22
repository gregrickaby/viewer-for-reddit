import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { boxOf, byTheme, expectApprovedLook, expectTapArea } from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { StateTable } from '@/components/design/story/state-table'
import { Action } from '@/components/design/ui/action'

/** Its props are a union, which react-docgen can't read, so the docs table takes its rows here. */
const argTypes = {
  place: {
    description:
      "Filled gray on a post, plain on a comment, a round 40px button in the site header, and a round bordered 32px one on the sidebar's edge.",
    table: { type: { summary: "'post' | 'comment' | 'header' | 'edge'" } },
  },
  icon: {
    description: 'Which icon to draw. Leave it out for a text-only action, such as Translate.',
    table: { type: { summary: 'IconName' } },
  },
  label: {
    description:
      'Text next to the icon, such as a count or `Save`. Without it, `aria-label` is required.',
    table: { type: { summary: 'string' } },
  },
  'aria-label': {
    description: 'The accessible name. Required when there is no visible label.',
    table: { type: { summary: 'string' } },
  },
  href: {
    description: "Makes the action a link, such as to a post's comments.",
    table: { type: { summary: 'string' } },
  },
  transitionTypes: {
    description: "A link only: the view transition types it starts, such as `['nav-forward']`.",
    table: { type: { summary: 'string[]' } },
  },
  prefetch: {
    description: "A link only: turns Next's prefetch off, for a link to the page it is on.",
    table: { type: { summary: 'false' } },
  },
}

const HIDDEN = ['!dev', '!autodocs', '!manifest']
const meta = preview.meta({
  title: 'Atoms/Action',
  component: Action,
  args: { icon: 'comment', label: '84', onClick: fn(), place: 'post' },
  argTypes,
})

/**
 * An action under a post: comments, save, share. It sits in a gray pill.
 *
 * @summary a gray pill action under a post
 */
export const OnPost = meta.story({
  name: 'On a post',
  tags: HIDDEN,
  args: { place: 'post' },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: '84' })
    await expect(getComputedStyle(button).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    // reddit.com's post action is a 32px pill with a 16px icon.
    await expect(boxOf(button).height).toBe(32)
    await expect(boxOf(button.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
    await expectTapArea(button)

    await userEvent.click(button)
    await expect(args.onClick).toHaveBeenCalledTimes(1)

    button.focus()
    await userEvent.keyboard('{Enter}')
    await expect(args.onClick).toHaveBeenCalledTimes(2)
    await userEvent.keyboard(' ')
    await expect(args.onClick).toHaveBeenCalledTimes(3)
  },
})

/**
 * An action on a comment, such as reply. It has no pill until it is pressed, and its icon and
 * label are gray.
 *
 * @summary a plain action on a comment
 */
export const OnComment = meta.story({
  name: 'On a comment',
  tags: HIDDEN,
  args: { icon: 'comment', label: 'Reply', place: 'comment' },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Reply' })
    await expect(getComputedStyle(button).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
    await expect(boxOf(button).height).toBe(32)
    // reddit.com's comment actions have 12px on each side and a 4px gap.
    await expect(getComputedStyle(button).paddingLeft).toBe('12px')
    await expect(getComputedStyle(button).paddingRight).toBe('12px')
    await expect(getComputedStyle(button).columnGap).toBe('4px')
  },
})

/**
 * Pass `href` and the action is a link that looks the same as the button, such as the comments
 * action that opens a post.
 *
 * @summary a post action that is a link
 */
export const AsLink = meta.story({
  name: 'As a link',
  tags: HIDDEN,
  args: { href: '/r/PlantClinic/comments/abc123', 'aria-label': '84 comments' },
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: '84 comments' })
    await expect(link).toHaveAttribute('href', '/r/PlantClinic/comments/abc123')
    await expect(link).toHaveTextContent('84')
    await expect(getComputedStyle(link).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(getComputedStyle(link).textDecorationLine).toBe('none')
    // The same 32px pill with a 16px icon as the button.
    await expect(boxOf(link).height).toBe(32)
    await expect(getComputedStyle(link).paddingLeft).toBe('12px')
    await expect(boxOf(link.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
    await expectTapArea(link)
  },
})

/**
 * A bare count says little to a screen reader, so give the button a clearer name with
 * `aria-label`. The visible text stays the count.
 *
 * @summary a count with a clearer accessible name
 */
export const CountWithName = meta.story({
  name: 'Count with a clearer name',
  tags: HIDDEN,
  args: { 'aria-label': '84 comments' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: '84 comments' })).toHaveTextContent('84')
  },
})

/**
 * Use the icon alone for a menu button such as more. Without a visible label the button must
 * have an `aria-label`, and the types enforce it.
 *
 * @summary an icon-only action with an accessible name
 */
export const IconOnly = meta.story({
  name: 'Icon only',
  tags: HIDDEN,
  args: { 'aria-label': 'More actions', icon: 'more', label: undefined },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'More actions' })
    await expect(button).toBeVisible()
    await expect(boxOf(button).height).toBe(32)
    await expectTapArea(button)
  },
})

/**
 * Leave the icon out for an action that is only a word, such as Translate. It keeps the pill, the
 * hover and focus looks and the 32px height.
 *
 * @summary a text-only action with no icon
 */
export const TextOnly = meta.story({
  name: 'Text only',
  tags: HIDDEN,
  args: { icon: undefined, label: 'Translate', place: 'comment' },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Translate' })
    await expect(button.querySelector('svg')).toBeNull()
    await expect(boxOf(button).height).toBe(32)
    await expectTapArea(button)
  },
})

/**
 * An action that can't be used right now.
 *
 * @summary an action that can't be used right now
 */
export const Disabled = meta.story({
  tags: HIDDEN,
  args: { disabled: true },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: '84' })
    await expect(button).toBeDisabled()
    await userEvent.click(button)
    await expect(args.onClick).not.toHaveBeenCalled()
  },
})

/** The comments action in the four states, then each icon and label. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { ...FORCED_STATES },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'action-all-states')
  },
  render: () => {
    const states = ['Normal', 'Pressed', 'Focused', 'Disabled']
    const types = ['Comments', 'Save', 'Share', 'More']
    return (
      <div>
        <StateTable
          columns={states}
          note="Filled gray on posts, plain on comments."
          rows={(['post', 'comment'] as const).map((place) => ({
            label: place === 'post' ? 'On a post' : 'On a comment',
            cells: states.map((state) => (
              <Action
                disabled={state === 'Disabled'}
                icon="comment"
                key={state}
                label="84"
                place={place}
              />
            )),
          }))}
          title="Other actions"
        />
        <StateTable
          columns={types}
          note="The same part with a different icon and label."
          rows={(['post', 'comment'] as const).map((place) => ({
            label: place === 'post' ? 'On a post' : 'On a comment',
            cells: [
              <Action
                icon="comment"
                key="comments"
                label={place === 'post' ? '84' : 'Reply'}
                place={place}
              />,
              <Action icon="saved" key="save" label="Save" place={place} />,
              <Action icon="share" key="share" label="Share" place={place} />,
              <Action aria-label="More actions" icon="more" key="more" place={place} />,
            ],
          }))}
          title="Other actions, by type"
        />
      </div>
    )
  },
})

/**
 * Working, such as while a comment is translated: it stays in the text color, not faded.
 *
 * @summary a busy action
 */
export const Busy = meta.story({
  args: {
    'aria-busy': true,
    'aria-disabled': true,
    icon: undefined,
    label: 'Translating…',
    place: 'comment',
  },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Translating…' })
    await expect(getComputedStyle(button).cursor).toBe('progress')
    await expect(getComputedStyle(button).color).toBe(
      byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'),
    )
  },
})
