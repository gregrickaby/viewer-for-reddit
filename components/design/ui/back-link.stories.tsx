import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { boxOf, byTheme, expectApprovedLook, expectTapArea } from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { StateTable } from '@/components/design/story/state-table'
import { BackLink } from '@/components/design/ui/back-link'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Atoms/Back link',
  component: BackLink,
  args: { href: '/r/PlantClinic', label: 'r/PlantClinic', onClick: fn() },
})

/**
 * A 32px gray circle with a 16px arrow and no visible text. Its accessible name says where it
 * goes.
 *
 * @summary a back link to a community
 */
export const ToCommunity = meta.story({
  name: 'To a community',
  tags: HIDDEN,
  play: async ({ canvas, canvasElement }) => {
    const link = canvas.getByRole('link', { name: 'Back to r/PlantClinic' })
    await expect(link).toHaveAttribute('href', '/r/PlantClinic')
    await expect(link.textContent).toBe('')
    await expect(boxOf(link)).toEqual({ width: 32, height: 32 })
    await expect(boxOf(link.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
    await expect(getComputedStyle(link).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(getComputedStyle(link).color).toBe(byTheme('rgb(0, 0, 0)', 'rgb(255, 255, 255)'))
    await expectTapArea(link)
    await expect(canvasElement.querySelector('svg')!).toHaveAttribute('aria-hidden', 'true')
  },
})

/**
 * The same button leading Home.
 *
 * @summary a back link to Home
 */
export const ToHome = meta.story({
  name: 'To Home',
  tags: HIDDEN,
  args: { href: '/home', label: 'Home' },
  play: async ({ canvas }) => {
    const link = canvas.getByRole('link', { name: 'Back to Home' })
    await expect(link).toHaveAttribute('href', '/home')
    await expect(link.textContent).toBe('')
  },
})

/**
 * Pressing the link runs `onClick`, which stops the navigation.
 *
 * @summary a back link press that stays on the page
 */
export const Press = ToCommunity.extend({
  name: 'Press, stops navigation',
  tags: HIDDEN,
  args: { onClick: fn((event) => event.preventDefault()) },
  play: async ({ args, canvas, userEvent }) => {
    const link = canvas.getByRole('link', { name: 'Back to r/PlantClinic' })
    await userEvent.click(link)
    await expect(args.onClick).toHaveBeenCalledTimes(1)
    link.focus()
    await userEvent.keyboard('{Enter}')
    await expect(args.onClick).toHaveBeenCalledTimes(2)
  },
})

/**
 * The back link in normal, pressed and focused states.
 *
 * @summary the back link in its states
 */
export const States = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { ...FORCED_STATES },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('tbody a')).toHaveLength(3)
    await expectApprovedLook(canvasElement, 'back-link-states')
  },
  render: () => {
    const states = ['Normal', 'Pressed', 'Focused']
    return (
      <StateTable
        columns={states}
        note="Gray at rest, a stronger gray when pressed, with a focus ring."
        rows={[
          {
            label: 'On a post',
            cells: states.map((state) => (
              <BackLink href="/r/PlantClinic" key={state} label="r/PlantClinic" />
            )),
          },
        ]}
        title="Back link"
      />
    )
  },
})
