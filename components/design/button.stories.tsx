import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Button } from '@/components/design/button'
import { boxOf, byTheme, expectApprovedLook, expectTapArea } from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { StateTable } from '@/components/design/story/state-table'

const meta = preview.meta({
  title: 'Atoms/Button',
  component: Button,
  args: { children: 'Sign in', onClick: fn() },
})

/**
 * The one main action on a screen, such as signing in. Use it once per screen so the eye knows
 * where to go.
 *
 * @summary the main action on a screen, in black
 */
export const Primary = meta.story({
  args: { variant: 'primary' },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Sign in' })
    // The fill comes from the redesign tokens, so this fails if the preview didn't load them.
    await expect(getComputedStyle(button).backgroundColor).toBe(
      byTheme('rgb(0, 0, 0)', 'rgb(238, 241, 243)'),
    )
    // reddit.com's main button is 40px high.
    await expect(boxOf(button).height).toBe(40)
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
 * Every action that isn't the main one, such as cancel or dismiss. Several can share a screen.
 *
 * @summary a gray button for actions that aren't the main one
 */
export const Secondary = meta.story({
  args: { children: 'Cancel', variant: 'secondary' },
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Cancel' })
    await expect(getComputedStyle(button).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(boxOf(button).height).toBe(40)
  },
})

/**
 * A button that can't be used right now. The browser blocks the click and keyboard focus.
 *
 * @summary a button that can't be used right now
 */
export const Disabled = meta.story({
  args: { disabled: true },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Sign in' })
    await expect(button).toBeDisabled()
    await userEvent.click(button)
    await expect(args.onClick).not.toHaveBeenCalled()
  },
})

/** Primary and secondary in the four states. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { ...FORCED_STATES, layout: 'padded' },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'button-all-states')
  },
  render: () => {
    const states = ['Normal', 'Pressed', 'Focused', 'Disabled']
    return (
      <StateTable
        columns={states}
        note="Black for the one main action on a screen, near-white in dark. Gray for the rest."
        rows={[
          {
            label: 'Primary',
            cells: states.map((state) => (
              <Button disabled={state === 'Disabled'} key={state}>
                Sign in
              </Button>
            )),
          },
          {
            label: 'Secondary',
            cells: states.map((state) => (
              <Button disabled={state === 'Disabled'} key={state} variant="secondary">
                Cancel
              </Button>
            )),
          },
        ]}
        title="Button"
      />
    )
  },
})
