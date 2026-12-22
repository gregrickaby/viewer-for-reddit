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
import { StateTable } from '@/components/design/story/state-table'
import { Choice } from '@/components/design/ui/choice'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Atoms/Choice',
  component: Choice,
  args: { label: 'Spam', name: 'reason', value: 'spam' },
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

/**
 * An option that isn't picked. The row is at least 44px tall, with the browser's own 20px
 * radio, tinted orange, and the label at 16/20.
 *
 * @summary a radio option that isn't picked
 */
export const NotChosen = meta.story({
  name: 'Not chosen',
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const radio = canvas.getByRole('radio', { name: 'Spam' })
    const row = radio.closest('label')!
    await expect(radio).not.toBeChecked()
    await expect(boxOf(radio)).toEqual({ width: 20, height: 20 })
    await expect(boxOf(row).height).toBeGreaterThanOrEqual(44)
    await expect(getComputedStyle(row).fontSize).toBe('16px')
    await expect(getComputedStyle(row).lineHeight).toBe('20px')
    await expect(getComputedStyle(row).columnGap).toBe('16px')
    await expect(getComputedStyle(row).borderRadius).toBe('8px')
    await expect(getComputedStyle(radio).accentColor).toBe('rgb(255, 69, 0)')
    await expect(getComputedStyle(radio).margin).toBe('2px 4px 2px 0px')
    await expect(getComputedStyle(row).color).toBe(byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'))
    await expectTapArea(row)
  },
})

/**
 * An option that is picked, such as the reason a form was sent with.
 *
 * @summary a radio option that is picked
 */
export const Chosen = meta.story({
  tags: HIDDEN,
  args: { defaultChecked: true },
  play: async ({ canvas }) => {
    const radio = canvas.getByRole('radio', { name: 'Spam' })
    await expect(radio).toBeChecked()
    await expectTapArea(radio.closest('label')!)
  },
})

/**
 * An option that can't be picked. The browser fades the radio, and the row takes no hover.
 *
 * @summary a radio option that can't be picked
 */
export const Disabled = meta.story({
  tags: HIDDEN,
  args: { disabled: true },
  play: async ({ canvas }) => {
    const radio = canvas.getByRole('radio', { name: 'Spam' })
    await expect(radio).toBeDisabled()
    await expect(getComputedStyle(radio.closest('label')!).cursor).toBe('not-allowed')
  },
})

/**
 * A picked option that can't be changed.
 *
 * @summary a picked radio option that can't be changed
 */
export const ChosenAndDisabled = meta.story({
  name: 'Chosen and disabled',
  tags: HIDDEN,
  args: { defaultChecked: true, disabled: true },
  play: async ({ canvas }) => {
    const radio = canvas.getByRole('radio', { name: 'Spam' })
    await expect(radio).toBeDisabled()
    await expect(radio).toBeChecked()
  },
})

const reasons = [
  { label: 'Spam', value: 'spam' },
  { label: 'Harassment', value: 'harassment' },
  { label: 'Misinformation', value: 'misinformation' },
]

/**
 * A group: a fieldset with a legend, one required radio group, and the second option picked.
 * Only one can be picked, and the legend names the group for screen readers.
 *
 * @summary a group of radio options in a fieldset
 */
export const Group = meta.story({
  render: () => (
    <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
      <legend style={{ font: 'var(--type-label)', padding: '0 8px 4px' }}>
        Why are you reporting this post?
      </legend>
      {reasons.map((reason) => (
        <Choice
          defaultChecked={reason.value === 'harassment'}
          key={reason.value}
          label={reason.label}
          name="reason"
          required
          value={reason.value}
        />
      ))}
    </fieldset>
  ),
  play: async ({ canvas }) => {
    const group = canvas.getByRole('group', { name: 'Why are you reporting this post?' })
    await expect(group).toBeInTheDocument()
    const radios = canvas.getAllByRole('radio')
    await expect(radios).toHaveLength(3)
    await expect(radios[1]).toBeChecked()
    await expect(radios[0]).toBeRequired()
  },
})

/**
 * A label too long for one line. It wraps, the row grows, and the radio stays 20px.
 *
 * @summary a radio option whose long label wraps
 */
export const LongLabel = meta.story({
  name: 'Long label',
  args: {
    label:
      'Content that tries to get other people to buy or sign up for something they did not ask about',
  },
  play: async ({ canvas }) => {
    const radio = canvas.getByRole('radio')
    const row = radio.closest('label')!
    await expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
    await expect(boxOf(radio)).toEqual({ width: 20, height: 20 })
    await expect(boxOf(row).height).toBeGreaterThan(44)
  },
})

/** The hovered row. It takes the hover fill; nothing hovers on a touch screen. */
export const Hover = meta.story({
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const row = canvas.getByRole('radio').closest('label')!
    if (!(await hoverWithMouse(row))) return
    await waitFor(() =>
      expect(getComputedStyle(row).backgroundColor).toBe(
        byTheme('rgb(246, 248, 249)', 'rgb(24, 28, 31)'),
      ),
    )
  },
})

/** The radio reached with the Tab key: a 2px ring in the focus color, 2px off the radio. */
export const Focused = meta.story({
  tags: HIDDEN,
  play: async ({ canvas, userEvent }) => {
    const radio = canvas.getByRole('radio')
    await userEvent.tab()
    await expect(radio).toHaveFocus()
    await expect(getComputedStyle(radio).outlineStyle).toBe('solid')
    await expect(getComputedStyle(radio).outlineWidth).toBe('2px')
    await expect(getComputedStyle(radio).outlineOffset).toBe('2px')
    await expect(getComputedStyle(radio).outlineColor).toBe(
      byTheme('rgb(1, 102, 141)', 'rgb(2, 185, 251)'),
    )
  },
})

/** In a group, the arrow keys move the pick, wrapping at the ends. */
export const ArrowKeys = meta.story({
  name: 'Arrow keys',
  tags: HIDDEN,
  render: () => (
    <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
      <legend>Reason</legend>
      {reasons.map((reason) => (
        <Choice
          defaultChecked={reason.value === 'spam'}
          key={reason.value}
          label={reason.label}
          name="reason"
          value={reason.value}
        />
      ))}
    </fieldset>
  ),
  play: async ({ canvas, userEvent }) => {
    const radios = canvas.getAllByRole('radio')
    radios[0]!.focus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(radios[1]).toBeChecked()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    await expect(radios[0]).toBeChecked()
    await userEvent.keyboard('{ArrowUp}')
    await expect(radios[2]).toBeChecked()
  },
})

/** A press on the label picks the option, and the form sends the picked value. */
export const Submit = meta.story({
  tags: HIDDEN,
  args: { onChange: fn() },
  render: function Render(args) {
    const [sent, setSent] = useState('none')
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setSent(String(new FormData(event.currentTarget).get('reason')))
        }}
      >
        <Choice {...args} label="Spam" value="spam" />
        <Choice {...args} label="Harassment" value="harassment" />
        <button type="submit">Send</button>
        <output>{sent}</output>
      </form>
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText('Harassment'))
    await expect(canvas.getByRole('radio', { name: 'Harassment' })).toBeChecked()
    await userEvent.click(canvas.getByRole('button', { name: 'Send' }))
    await expect(canvas.getByRole('status')).toHaveTextContent('harassment')
  },
})

/** Not chosen and chosen in the four states. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { layout: 'padded', table: true },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'choice-all-states', { forcedStates: false })
  },
  render: () => {
    const states = ['Normal', 'Disabled']
    return (
      <StateTable
        columns={states}
        note="The browser's own radio, tinted orange, in a 44px row. The pressed, hovered and focused looks are in the stories of their own."
        rows={[false, true].map((on) => ({
          label: on ? 'Chosen' : 'Not chosen',
          cells: states.map((state) => (
            <div key={state} style={{ inlineSize: 200 }}>
              <Choice
                defaultChecked={on}
                disabled={state === 'Disabled'}
                label="Spam"
                name={`${state}-${on}`}
                value="spam"
              />
            </div>
          )),
        }))}
        title="Choice"
      />
    )
  },
})
