import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { Button, ButtonLink } from '@/components/design/button'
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

/**
 * The 24px button for a post's header, such as Join on a community you haven't joined. It is
 * black (near-white in dark), with bold 12px text and 12px of padding on each side. It is the
 * one place `primary` can sit beside other primary buttons on a screen.
 *
 * @summary a small black button for a post's header
 */
export const ExtraSmall = meta.story({
  name: 'Extra small',
  args: { children: 'Join', size: 'xs', variant: 'primary' },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Join' })
    // reddit.com's Join button is 24px high, in bold 12px type.
    await expect(boxOf(button).height).toBe(24)
    // 11px of padding plus the 1px transparent border, a side. The text width differs a little
    // between macOS and Linux, so the whole width has a tolerance.
    await expect(getComputedStyle(button).paddingLeft).toBe('11px')
    await expect(getComputedStyle(button).paddingRight).toBe('11px')
    await expect(Math.abs(button.getBoundingClientRect().width - 49.5)).toBeLessThanOrEqual(2)
    await expect(getComputedStyle(button).fontWeight).toBe('700')
    await expect(getComputedStyle(button).fontSize).toBe('12px')
    await expect(getComputedStyle(button).backgroundColor).toBe(
      byTheme('rgb(0, 0, 0)', 'rgb(238, 241, 243)'),
    )
    await expect(getComputedStyle(button).color).toBe(byTheme('rgb(255, 255, 255)', 'rgb(0, 0, 0)'))
    await expectTapArea(button)
    await userEvent.click(button)
    await expect(args.onClick).toHaveBeenCalledTimes(1)
  },
})

/**
 * The 32px button for a retry inside a message, such as a failed section. It has 12px semibold
 * type and 10px of padding on each side, border included.
 *
 * @summary a 32px button for a retry inside a message
 */
export const Small = meta.story({
  args: { children: 'Try again', size: 'sm', variant: 'primary' },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Try again' })
    const style = getComputedStyle(button)
    await expect(boxOf(button).height).toBe(32)
    await expect(style.fontWeight).toBe('600')
    await expect(style.fontSize).toBe('12px')
    await expect(style.lineHeight).toBe('16px')
    // 9px of padding plus the 1px transparent border, a side.
    await expect(style.paddingLeft).toBe('9px')
    await expect(style.paddingRight).toBe('9px')
    await expect(style.borderLeftWidth).toBe('1px')
    await expect(style.borderRightWidth).toBe('1px')
    await expect(style.backgroundColor).toBe(byTheme('rgb(0, 0, 0)', 'rgb(238, 241, 243)'))
    await expectTapArea(button)
    await userEvent.click(button)
    await expect(args.onClick).toHaveBeenCalledTimes(1)
  },
})

/**
 * The 48px button for a retry under a feed. It has 14px semibold type and 16px of padding on
 * each side, border included.
 *
 * @summary a 48px button for a retry under a feed
 */
export const Large = meta.story({
  args: { children: 'Try again', size: 'lg', variant: 'primary' },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Try again' })
    const style = getComputedStyle(button)
    await expect(boxOf(button).height).toBe(48)
    await expect(style.fontWeight).toBe('600')
    await expect(style.fontSize).toBe('14px')
    await expect(style.lineHeight).toBe('20px')
    // 15px of padding plus the 1px transparent border, a side.
    await expect(style.paddingLeft).toBe('15px')
    await expect(style.paddingRight).toBe('15px')
    await expect(style.borderLeftWidth).toBe('1px')
    await expect(style.borderRightWidth).toBe('1px')
    await expect(style.backgroundColor).toBe(byTheme('rgb(0, 0, 0)', 'rgb(238, 241, 243)'))
    await expectTapArea(button)
    await userEvent.click(button)
    await expect(args.onClick).toHaveBeenCalledTimes(1)
  },
})

/**
 * An action that leaves the page, such as signing in again, drawn as a button. It is a link, so it
 * keeps its address, query string included, and a visited address doesn't change its color.
 *
 * @summary a link drawn as a button
 */
export const AsLink = meta.story({
  name: 'As a link',
  render: () => (
    <ButtonLink href="/api/auth/login?returnTo=%2Fr%2FPugLife">Sign in again</ButtonLink>
  ),
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Sign in again' })
    await expect(link).toHaveAttribute('href', '/api/auth/login?returnTo=%2Fr%2FPugLife')
    await expect(boxOf(link).height).toBe(40)
    await expect(getComputedStyle(link).textDecorationLine).toBe('none')
    await expect(getComputedStyle(link).backgroundColor).toBe(
      byTheme('rgb(0, 0, 0)', 'rgb(238, 241, 243)'),
    )
    await expect(getComputedStyle(link).color).toBe(byTheme('rgb(255, 255, 255)', 'rgb(0, 0, 0)'))
    await expectTapArea(link)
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
