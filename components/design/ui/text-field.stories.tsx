import { useState } from 'react'
import { expect, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
  atRest,
} from '@/components/design/story/play'
import { StateTable } from '@/components/design/story/state-table'
import { TextField } from '@/components/design/ui/text-field'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Atoms/Text field',
  component: TextField,
  args: { label: 'Display name', name: 'display-name' },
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
  // Its props are a union, which react-docgen can't read, so the docs table takes its rows here.
  argTypes: {
    label: {
      description: 'The visible label, inside the field. Without it, `aria-label` is required.',
      table: { type: { summary: 'string' } },
    },
    'aria-label': {
      description: 'The accessible name of a field with no visible label.',
      table: { type: { summary: 'string' } },
    },
    hint: {
      description: 'Help shown under the field and read after its name. An error takes its place.',
      table: { type: { summary: 'string' } },
    },
    error: {
      description:
        'Says what is wrong. The field gets a red ring, an icon goes with the message, and the field is marked invalid.',
      table: { type: { summary: 'string' } },
    },
    multiline: {
      description:
        'Several lines: a textarea that grows with its text up to 10 lines, then scrolls.',
      table: { type: { summary: 'boolean' } },
    },
    rows: {
      description: 'With `multiline`, the lines it shows when empty. It defaults to 3.',
      table: { type: { summary: 'number' } },
    },
  },
})

const FILL = ['rgb(229, 235, 238)', 'rgb(42, 50, 54)'] as const
const FILL_HOVER = ['rgb(219, 228, 233)', 'rgb(51, 61, 66)'] as const
const TEXT = ['rgb(24, 28, 31)', 'rgb(238, 241, 243)'] as const
const MUTED = ['rgb(92, 108, 116)', 'rgb(139, 162, 173)'] as const
const DISABLED = ['rgba(0, 0, 0, 0.247)', 'rgba(255, 255, 255, 0.247)'] as const
const DANGER = ['rgb(188, 1, 23)', 'rgb(255, 79, 64)'] as const
const FOCUS = ['rgb(1, 102, 141)', 'rgb(2, 185, 251)'] as const

/** The box that carries the fill and the rings: the control's parent. */
function fieldOf(control: HTMLElement) {
  return control.parentElement!
}

/** How far the label's top is below the field's top. */
function labelTop(control: HTMLElement) {
  const label = fieldOf(control).querySelector('label')!
  return Math.round(
    label.getBoundingClientRect().top - fieldOf(control).getBoundingClientRect().top,
  )
}

/** The label eases up over 0.15s, so a position is read once it has settled. */
async function expectLabelTop(control: HTMLElement, top: number) {
  await atRest(fieldOf(control))
  await waitFor(() => expect(labelTop(control)).toBe(top))
}

/**
 * A field with nothing in it. The box is 56px tall with the label inside at 16/20, and the
 * placeholder stays hidden until the label floats.
 *
 * @summary an empty text field with its label inside
 */
export const Empty = meta.story({
  tags: HIDDEN,
  args: { placeholder: 'What should people call you?' },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox', { name: 'Display name' })
    const field = fieldOf(control)
    const label = field.querySelector('label')!
    await expect(boxOf(field).height).toBe(56)
    await expect(getComputedStyle(field).borderRadius).toBe('20px')
    await expect(getComputedStyle(field).backgroundColor).toBe(byTheme(...FILL))
    await expect(getComputedStyle(control).color).toBe(byTheme(...TEXT))
    await expect(getComputedStyle(control).fontSize).toBe('16px')
    await expect(getComputedStyle(control).lineHeight).toBe('20px')
    await expect(getComputedStyle(control).paddingInline).toBe('16px')
    await expect(getComputedStyle(label).fontSize).toBe('16px')
    await expect(getComputedStyle(label).lineHeight).toBe('20px')
    await expect(getComputedStyle(label).color).toBe(byTheme(...MUTED))
    await expect(labelTop(control)).toBe(18)
    await expect(getComputedStyle(control, '::placeholder').opacity).toBe('0')
    await expectTapArea(control)
  },
})

/**
 * A field with text from the start. The label is already up at 12/16, with no script needed.
 *
 * @summary a text field with a value and its label floated
 */
export const Filled = meta.story({
  tags: HIDDEN,
  args: { defaultValue: 'Robin Hale' },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox', { name: 'Display name' })
    const label = fieldOf(control).querySelector('label')!
    await expect(control).toHaveValue('Robin Hale')
    await expect(getComputedStyle(label).fontSize).toBe('12px')
    await expect(getComputedStyle(label).lineHeight).toBe('16px')
    await expect(labelTop(control)).toBe(8)
  },
})

/**
 * A field with no visible label: 40px tall, named by an `aria-label`. The placeholder shows
 * from the start. The control is 44px tall inside the 40px fill, which is its tap area.
 *
 * @summary a text field with no visible label
 */
export const NoVisibleLabel = meta.story({
  name: 'No visible label',
  render: () => <TextField aria-label="Search communities" name="q" placeholder="Search" />,
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox', { name: 'Search communities' })
    await expect(boxOf(fieldOf(control)).height).toBe(40)
    await expect(boxOf(control).height).toBe(44)
    await expect(fieldOf(control).querySelector('label')).toBeNull()
    await expect(getComputedStyle(control, '::placeholder').opacity).toBe('1')
    await expect(getComputedStyle(control, '::placeholder').color).toBe(byTheme(...MUTED))
    await expectTapArea(control)
  },
})

/**
 * Several lines. It shows three, grows with its text up to ten lines, then scrolls inside. The
 * label stays in a strip at the top, so scrolled text never passes under it. A browser that can't
 * size a field to its text keeps three lines, scrolls, and lets a person drag the field taller up
 * to ten.
 *
 * @summary a text field with several lines
 */
export const SeveralLines = meta.story({
  name: 'Several lines',
  args: { label: 'About you', multiline: true, name: 'about' },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox', { name: 'About you' })
    await expect(control.tagName).toBe('TEXTAREA')
    await expect(boxOf(control).height).toBe(96)
    await expect(boxOf(fieldOf(control)).height).toBe(96)
    await expect(getComputedStyle(control).resize).toBe(
      CSS.supports('field-sizing', 'content') ? 'none' : 'vertical',
    )
    await expectTapArea(control)
  },
})

/**
 * A hint under the field at a 16px inset, read after the name.
 *
 * @summary a text field with a hint
 */
export const WithHint = meta.story({
  name: 'Hint',
  tags: HIDDEN,
  args: { hint: 'Shown on your profile. You can change it any time.' },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox')
    const hint = canvas.getByText(/^Shown on your profile/)
    await expect(control).toHaveAccessibleDescription(hint.textContent!)
    await expect(getComputedStyle(hint).color).toBe(byTheme(...MUTED))
    await expect(getComputedStyle(hint).fontSize).toBe('12px')
    await expect(
      Math.round(hint.getBoundingClientRect().left - fieldOf(control).getBoundingClientRect().left),
    ).toBe(16)
  },
})

/**
 * A field that failed a check: a 1px red ring, an icon and a message. The message is read after
 * the name, and the field is marked invalid.
 *
 * @summary a text field with an error
 */
export const WithError = meta.story({
  name: 'Error',
  tags: HIDDEN,
  args: { defaultValue: 'x', error: 'Use at least 3 characters' },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox', { name: 'Display name' })
    const message = canvas.getByText('Use at least 3 characters')
    await expect(control).toHaveAttribute('aria-invalid', 'true')
    await expect(control).toHaveAccessibleDescription('Use at least 3 characters')
    await expect(getComputedStyle(message).color).toBe(byTheme(...DANGER))
    const ring = getComputedStyle(fieldOf(control), '::after')
    await expect(ring.borderTopWidth).toBe('1px')
    await expect(ring.borderTopColor).toBe(byTheme(...DANGER))
    const icon = message.querySelector('svg')!
    await expect(icon.getAttribute('viewBox')).toBe('0 0 20 20')
    await expect(boxOf(icon)).toEqual({ width: 16, height: 16 })
  },
})

/**
 * A required field: a red mark after the label, which a screen reader doesn't read twice because
 * the field is marked required.
 *
 * @summary a required text field
 */
export const Required = meta.story({
  args: { required: true },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox', { name: 'Display name' })
    await expect(control).toBeRequired()
    const mark = canvas.getByText('*')
    await expect(mark).toHaveAttribute('aria-hidden', 'true')
    await expect(getComputedStyle(mark).color).toBe(byTheme(...DANGER))
  },
})

/**
 * A field with a limit. The count sits at the end of the line under the field and is read with
 * the description, not on every key.
 *
 * @summary a text field with a character count
 */
export const WithCount = meta.story({
  name: 'With count',
  args: { defaultValue: 'Robin Hale', hint: 'Shown on your profile', maxLength: 40 },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox', { name: 'Display name' })
    await waitFor(() => expect(canvas.getByText('10 / 40')).toBeVisible())
    await expect(control).toHaveAttribute('maxlength', '40')
    await expect(control).toHaveAccessibleDescription('Shown on your profile 10 / 40')
    await expect(getComputedStyle(canvas.getByText('10 / 40')).color).toBe(byTheme(...MUTED))
  },
})

/**
 * A field that can't be used. The text and label go pale and the fill stays.
 *
 * @summary a text field that can't be used
 */
export const Disabled = meta.story({
  tags: HIDDEN,
  args: { defaultValue: 'Robin Hale', disabled: true },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox', { name: 'Display name' })
    await expect(control).toBeDisabled()
    await expect(getComputedStyle(control).color).toBe(byTheme(...DISABLED))
    await expect(getComputedStyle(fieldOf(control).querySelector('label')!).color).toBe(
      byTheme(...DISABLED),
    )
    await expect(getComputedStyle(fieldOf(control)).backgroundColor).toBe(byTheme(...FILL))
  },
})

/**
 * A label too long for the field. It stays on one line and is cut with an ellipsis, in both
 * places it sits.
 *
 * @summary a text field whose long label is cut
 */
export const LongLabel = meta.story({
  name: 'Long label',
  args: {
    label: 'The name other people see beside your posts, comments and awards in every community',
  },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox')
    const label = fieldOf(control).querySelector('label')!
    await expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
    await expect(boxOf(label).height).toBe(20)
    await expect(boxOf(fieldOf(control)).height).toBe(56)
  },
})

/** The hovered field takes the darker fill. */
export const Hover = meta.story({
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const control = canvas.getByRole('textbox')
    if (!(await hoverWithMouse(control))) return
    await waitFor(() =>
      expect(getComputedStyle(fieldOf(control)).backgroundColor).toBe(byTheme(...FILL_HOVER)),
    )
  },
})

/** The field reached with the Tab key: a 2px ring 2px off the box, the label floated, the placeholder shown. */
export const Focused = meta.story({
  tags: HIDDEN,
  args: { placeholder: 'What should people call you?' },
  play: async ({ canvas, userEvent }) => {
    const control = canvas.getByRole('textbox')
    await userEvent.tab()
    await expect(control).toHaveFocus()
    const field = getComputedStyle(fieldOf(control))
    await expect(field.outlineStyle).toBe('solid')
    await expect(field.outlineWidth).toBe('2px')
    await expect(field.outlineOffset).toBe('2px')
    await expect(field.outlineColor).toBe(byTheme(...FOCUS))
    await expectLabelTop(control, 8)
    await expect(getComputedStyle(control, '::placeholder').opacity).toBe('1')
  },
})

/** Typing floats the label, and clearing the text lets it down again once focus has left. */
export const Typing = meta.story({
  tags: HIDDEN,
  play: async ({ canvas, userEvent }) => {
    const control = canvas.getByRole('textbox')
    await expect(labelTop(control)).toBe(18)
    await userEvent.type(control, 'Robin')
    await userEvent.tab()
    await expectLabelTop(control, 8)
    await userEvent.clear(control)
    await userEvent.tab()
    await expectLabelTop(control, 18)
  },
})

/** The text grows the box one line at a time up to ten lines, then scrolls inside, and the label stays put. */
export const Growing = meta.story({
  tags: HIDDEN,
  args: { label: 'About you', multiline: true, name: 'about' },
  play: async ({ canvas, userEvent }) => {
    const control = canvas.getByRole('textbox')
    const lines = (count: number) => Array.from({ length: count }, (_, i) => `Line ${i + 1}`)
    await userEvent.click(control)
    await userEvent.type(control, lines(6).join('{Enter}'))
    if (CSS.supports('field-sizing', 'content')) {
      await waitFor(() => expect(boxOf(control).height).toBe(6 * 20 + 36))
      await userEvent.type(control, `{Enter}${lines(14).join('{Enter}')}`)
      await waitFor(() => expect(boxOf(control).height).toBe(10 * 20 + 36))
    } else {
      await expect(boxOf(control).height).toBe(96)
    }
    await expect(control.scrollHeight).toBeGreaterThan(control.clientHeight)
    await expectLabelTop(control, 8)
  },
})

/** Typing and clearing change the count. */
export const Counting = meta.story({
  tags: HIDDEN,
  args: { defaultValue: 'Robin', maxLength: 20 },
  play: async ({ canvas, userEvent }) => {
    const control = canvas.getByRole('textbox')
    await waitFor(() => expect(canvas.getByText('5 / 20')).toBeVisible())
    await userEvent.type(control, ' Hale')
    await expect(canvas.getByText('10 / 20')).toBeVisible()
    await userEvent.clear(control)
    await expect(canvas.getByText('0 / 20')).toBeVisible()
  },
})

/** A form reset puts back the default text, the floated label and the count. */
export const Reset = meta.story({
  tags: HIDDEN,
  args: { defaultValue: 'Robin', maxLength: 20 },
  render: (args) => (
    <form>
      <TextField {...args} />
      <button type="reset">Reset</button>
    </form>
  ),
  play: async ({ canvas, userEvent }) => {
    const control = canvas.getByRole('textbox')
    await userEvent.clear(control)
    await userEvent.type(control, 'Someone else')
    await expect(canvas.getByText('12 / 20')).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Reset' }))
    await waitFor(() => expect(canvas.getByText('5 / 20')).toBeVisible())
    await expect(control).toHaveValue('Robin')
  },
})

/** In a form, a submit sends the field under its own name. */
export const Submit = meta.story({
  tags: HIDDEN,
  args: { name: 'display-name' },
  render: function Render(args) {
    const [sent, setSent] = useState('none')
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          setSent(String(new FormData(event.currentTarget).get('display-name')))
        }}
      >
        <TextField {...args} />
        <button type="submit">Save</button>
        <output>{sent}</output>
      </form>
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole('textbox'), 'Robin')
    await userEvent.click(canvas.getByRole('button', { name: 'Save' }))
    await expect(canvas.getByRole('status')).toHaveTextContent('Robin')
  },
})

/** One line, several lines and no label, each empty, filled, with a hint, with an error and disabled. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { layout: 'padded', table: true },
  play: async ({ canvasElement }) => {
    await expectApprovedLook(canvasElement, 'text-field-all-states', { forcedStates: false })
  },
  render: () => {
    const states = ['Empty', 'Filled', 'Hint', 'Error', 'Disabled']
    const cell = (kind: string, state: string) => {
      const base = {
        name: `${kind}-${state}`.toLowerCase().replace(/ /g, '-'),
        ...(state === 'Filled' || state === 'Disabled' ? { defaultValue: 'Robin Hale' } : {}),
        ...(state === 'Hint' ? { hint: 'Shown on your profile' } : {}),
        ...(state === 'Error' ? { defaultValue: 'x', error: 'Use at least 3 characters' } : {}),
        disabled: state === 'Disabled',
      }
      if (kind === 'No label') {
        return <TextField {...base} aria-label={`${state} field`} placeholder="Search" />
      }
      return kind === 'Several lines' ? (
        <TextField {...base} label="About you" multiline rows={3} />
      ) : (
        <TextField {...base} label="Display name" />
      )
    }
    return (
      <StateTable
        columns={states}
        note="Filled fill, 20px corners. The label floats up once there is text or focus."
        rows={['One line', 'Several lines', 'No label'].map((kind) => ({
          label: kind,
          cells: states.map((state) => (
            <div key={state} style={{ inlineSize: 200 }}>
              {cell(kind, state)}
            </div>
          )),
        }))}
        title="Text field"
      />
    )
  },
})
