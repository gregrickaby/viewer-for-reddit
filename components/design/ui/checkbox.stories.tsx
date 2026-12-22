import { useState } from 'react'
import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
} from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { StateTable } from '@/components/design/story/state-table'
import { Checkbox } from '@/components/design/ui/checkbox'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Atoms/Checkbox',
  component: Checkbox,
  args: { checked: false, label: 'Pets', onClick: fn() },
  decorators: [
    (Story, { parameters }) =>
      parameters.table ? (
        <Story />
      ) : (
        <div style={{ inlineSize: 320 }}>
          <Story />
        </div>
      ),
  ],
})

function boxColor(canvasElement: HTMLElement) {
  return getComputedStyle(canvasElement.querySelector('svg')!).color
}

/**
 * A box that isn't ticked: a 16px outline in a 44px row, with the label at 14/20.
 *
 * @summary a tick box that isn't ticked
 */
export const Unticked = meta.story({
  tags: HIDDEN,
  play: async ({ canvas, canvasElement }) => {
    const box = canvas.getByRole('checkbox', { name: 'Pets' })
    await expect(box).toHaveAttribute('aria-checked', 'false')
    await expect(box).toHaveAttribute('type', 'submit')
    await expect(boxOf(canvasElement.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
    await expect(boxOf(box).height).toBeGreaterThanOrEqual(44)
    await expect(getComputedStyle(box).fontSize).toBe('14px')
    await expect(getComputedStyle(box).lineHeight).toBe('20px')
    await expect(getComputedStyle(box).columnGap).toBe('4px')
    await expect(getComputedStyle(box).color).toBe(byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'))
    await expect(boxColor(canvasElement)).toBe(byTheme('rgb(92, 108, 116)', 'rgb(139, 162, 173)'))
    await expectTapArea(box)
  },
})

/**
 * A box that is ticked: filled black (near-white in dark) with a check cut out.
 *
 * @summary a tick box that is ticked
 */
export const Ticked = meta.story({
  tags: HIDDEN,
  args: { checked: true },
  play: async ({ canvas, canvasElement }) => {
    const box = canvas.getByRole('checkbox', { name: 'Pets' })
    await expect(box).toHaveAttribute('aria-checked', 'true')
    await expect(boxColor(canvasElement)).toBe(byTheme('rgb(0, 0, 0)', 'rgb(238, 241, 243)'))
    await expectTapArea(box)
  },
})

/**
 * A box that can't be used. The row is half faded and the box is pale gray, ticked or not.
 *
 * @summary a tick box that can't be used
 */
export const Disabled = meta.story({
  tags: HIDDEN,
  args: { disabled: true },
  play: async ({ canvas, canvasElement }) => {
    const box = canvas.getByRole('checkbox', { name: 'Pets' })
    await expect(box).toBeDisabled()
    await expect(getComputedStyle(box).opacity).toBe('0.5')
    await expect(boxColor(canvasElement)).toBe(byTheme('rgb(214, 214, 214)', 'rgb(48, 48, 48)'))
  },
})

/**
 * A ticked box that can't be used.
 *
 * @summary a ticked tick box that can't be used
 */
export const TickedAndDisabled = meta.story({
  name: 'Ticked and disabled',
  tags: HIDDEN,
  args: { checked: true, disabled: true },
  play: async ({ canvas, canvasElement }) => {
    const box = canvas.getByRole('checkbox', { name: 'Pets' })
    await expect(box).toBeDisabled()
    await expect(box).toHaveAttribute('aria-checked', 'true')
    await expect(boxColor(canvasElement)).toBe(byTheme('rgb(214, 214, 214)', 'rgb(48, 48, 48)'))
  },
})

/**
 * A box that failed a check. The box is red and a message under the label explains, which a
 * screen reader reads after the name.
 *
 * @summary a tick box with an error message
 */
export const WithError = meta.story({
  name: 'Error',
  args: { error: 'Pick at least one list' },
  play: async ({ canvas, canvasElement }) => {
    const box = canvas.getByRole('checkbox', { name: 'Pets' })
    await expect(box).toHaveAttribute('aria-invalid', 'true')
    await expect(box).toHaveAccessibleDescription('Pick at least one list')
    await expect(boxColor(canvasElement)).toBe(byTheme('rgb(188, 1, 23)', 'rgb(255, 79, 64)'))
    await expect(getComputedStyle(canvas.getByText('Pick at least one list')).color).toBe(
      byTheme('rgb(188, 1, 23)', 'rgb(255, 79, 64)'),
    )
  },
})

/**
 * A label too long for one line. It wraps, the row grows, and the box stays 16px.
 *
 * @summary a tick box whose long label wraps
 */
export const LongLabel = meta.story({
  name: 'Long label',
  args: {
    checked: true,
    label: 'Add every community I join from now on to my list of pets and other animals',
  },
  play: async ({ canvas, canvasElement }) => {
    const box = canvas.getByRole('checkbox')
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth)
    await expect(boxOf(canvasElement.querySelector('svg')!)).toEqual({ width: 16, height: 16 })
    await expect(boxOf(canvas.getByText(/^Add every/)).height).toBeGreaterThan(20)
  },
})

/** The hovered box: a ticked one takes the darker fill, an unticked one a darker outline. */
export const Hover = meta.story({
  tags: HIDDEN,
  render: (args) => (
    <>
      <Checkbox {...args} label="Off" />
      <Checkbox {...args} checked label="On" />
    </>
  ),
  play: async ({ canvas }) => {
    const color = (name: string) =>
      getComputedStyle(canvas.getByRole('checkbox', { name }).querySelector('svg')!).color
    if (!(await hoverWithMouse(canvas.getByRole('checkbox', { name: 'Off' })))) return
    await waitFor(() => expect(color('Off')).toBe(byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)')))
    await hoverWithMouse(canvas.getByRole('checkbox', { name: 'On' }))
    await waitFor(() => expect(color('On')).toBe(byTheme('rgb(33, 39, 42)', 'rgb(255, 255, 255)')))
  },
})

/** The box reached with the Tab key: a 2px ring in the focus color, 2px off the row. */
export const Focused = meta.story({
  tags: HIDDEN,
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole('checkbox')
    await userEvent.tab()
    await expect(box).toHaveFocus()
    await expect(getComputedStyle(box).outlineStyle).toBe('solid')
    await expect(getComputedStyle(box).outlineWidth).toBe('2px')
    await expect(getComputedStyle(box).outlineOffset).toBe('2px')
    await expect(getComputedStyle(box).outlineColor).toBe(
      byTheme('rgb(1, 102, 141)', 'rgb(2, 185, 251)'),
    )
  },
})

/** A box the story keeps, so a press, Enter or Space ticks and unticks it. */
export const Toggle = meta.story({
  tags: HIDDEN,
  render: function Render(args) {
    const [checked, setChecked] = useState(args.checked)
    return (
      <Checkbox
        {...args}
        checked={checked}
        onClick={(event) => {
          args.onClick?.(event)
          setChecked((value) => !value)
        }}
      />
    )
  },
  play: async ({ args, canvas, userEvent }) => {
    const box = canvas.getByRole('checkbox')
    await userEvent.click(box)
    await expect(box).toHaveAttribute('aria-checked', 'true')
    await userEvent.keyboard('{Enter}')
    await expect(box).toHaveAttribute('aria-checked', 'false')
    await userEvent.keyboard(' ')
    await expect(box).toHaveAttribute('aria-checked', 'true')
    await expect(args.onClick).toHaveBeenCalledTimes(3)
  },
})

/** Inside a form, a press sends the form with the box's own name and value. */
export const Submit = meta.story({
  tags: HIDDEN,
  args: { name: 'member', value: 'toggle' },
  render: function Render(args) {
    const [sent, setSent] = useState('none')
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
          setSent(`${submitter.name}=${submitter.value}`)
        }}
      >
        <Checkbox {...args} />
        <output>{sent}</output>
      </form>
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('checkbox'))
    await expect(canvas.getByRole('status')).toHaveTextContent('member=toggle')
  },
})

/** Unticked and ticked in the four states, and with an error. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { ...FORCED_STATES, layout: 'padded', table: true },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'checkbox-all-states', { pressed: false })
  },
  render: () => {
    const states = ['Normal', 'Focused', 'Disabled']
    return (
      <StateTable
        columns={states}
        note="Ticked is filled black (near-white in dark). A box that can't be used is pale and half faded."
        rows={[false, true].map((checked) => ({
          label: checked ? 'Ticked' : 'Unticked',
          cells: states.map((state) => (
            <div key={state} style={{ inlineSize: 140 }}>
              <Checkbox checked={checked} disabled={state === 'Disabled'} label="Pets" />
            </div>
          )),
        }))}
        title="Checkbox"
      />
    )
  },
})
