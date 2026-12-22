import { useState } from 'react'
import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import {
  boxOf,
  byTheme,
  comparesLooks,
  expectApprovedLook,
  expectTapArea,
  hoverWithMouse,
  atRest,
} from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { StateTable } from '@/components/design/story/state-table'
import { Switch } from '@/components/design/ui/switch'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Atoms/Switch',
  component: Switch,
  args: { label: 'Show NSFW content', on: false, onClick: fn() },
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
 * Fills ease in over 0.3s, and a story switches theme right after it first draws, so a fill is
 * read once the ease has finished.
 */
async function expectFill(element: HTMLElement, color: string) {
  await atRest(element)
  await waitFor(() => expect(getComputedStyle(element).backgroundColor).toBe(color))
}

/** The track and knob of the switch, as pixels from the track's start edge to the knob's. */
function parts(canvas: HTMLElement) {
  const control = canvas.querySelector<HTMLElement>('[role="switch"]')!
  const track = control.querySelector<HTMLElement>('[aria-hidden="true"]')!
  const knob = track.firstElementChild as HTMLElement
  return { control, track, knob }
}

function slide(canvasElement: HTMLElement) {
  const { knob, track } = parts(canvasElement)
  return Math.round(knob.getBoundingClientRect().left - track.getBoundingClientRect().left)
}

/**
 * A switch that is off. The track is 48x32 with 2px of padding, and the 28px white knob sits at
 * the start. The whole row is the button, at least 44px tall.
 *
 * @summary a switch that is off
 */
export const Off = meta.story({
  tags: HIDDEN,
  play: async ({ canvas, canvasElement }) => {
    const control = canvas.getByRole('switch', { name: 'Show NSFW content' })
    const { knob, track } = parts(canvasElement)
    await expect(control).toHaveAttribute('aria-checked', 'false')
    await expect(control).toHaveAttribute('type', 'submit')
    await expect(boxOf(track)).toEqual({ width: 48, height: 32 })
    await expect(boxOf(knob)).toEqual({ width: 28, height: 28 })
    await expect(getComputedStyle(track).paddingLeft).toBe('2px')
    await expect(getComputedStyle(track).borderRadius).toBe('999px')
    await expect(getComputedStyle(track).boxShadow).toContain('inset')
    await expect(getComputedStyle(track).boxShadow).toContain('0px 1px 2px 0px')
    await expectFill(track, byTheme('rgb(164, 189, 202)', 'rgb(61, 73, 78)'))
    await expectFill(knob, 'rgb(255, 255, 255)')
    await expect(getComputedStyle(knob).boxShadow).toContain('0px 1px 4px 0px')
    await expect(knob.querySelector('svg')).toBeNull()
    await expect(slide(canvasElement)).toBe(2)
    await expect(boxOf(control).height).toBeGreaterThanOrEqual(44)
    await expectTapArea(control)
  },
})

/**
 * A switch that is on. The track is black (a light blue-gray in dark), the knob has slid 16px
 * to the end, and a 12px black check shows in it.
 *
 * @summary a switch that is on, with a check in its knob
 */
export const On = meta.story({
  tags: HIDDEN,
  args: { on: true },
  play: async ({ canvas, canvasElement }) => {
    const control = canvas.getByRole('switch', { name: 'Show NSFW content' })
    const { knob, track } = parts(canvasElement)
    await expect(control).toHaveAttribute('aria-checked', 'true')
    await expectFill(track, byTheme('rgb(0, 0, 0)', 'rgb(151, 175, 188)'))
    // 2px of padding plus the 16px slide.
    await expect(slide(canvasElement)).toBe(18)
    const check = knob.querySelector('svg')!
    await expect(boxOf(check)).toEqual({ width: 12, height: 12 })
    await expect(check).toHaveAttribute('viewBox', '0 0 12 12')
    await expect(getComputedStyle(check).color).toBe('rgb(0, 0, 0)')
    await expectTapArea(control)
  },
})

/**
 * A switch that can't be used. The track and knob are pale, the label is half faded, and the
 * browser blocks the click and keyboard focus.
 *
 * @summary a switch that is off and can't be used
 */
export const Disabled = meta.story({
  tags: HIDDEN,
  args: { disabled: true },
  play: async ({ canvas, canvasElement }) => {
    const control = canvas.getByRole('switch', { name: 'Show NSFW content' })
    const { knob, track } = parts(canvasElement)
    await expect(control).toBeDisabled()
    await expectFill(track, byTheme('rgb(248, 248, 248)', 'rgb(19, 19, 19)'))
    await expectFill(knob, byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'))
    await expect(getComputedStyle(control.firstElementChild!).opacity).toBe('0.5')
    await expect(slide(canvasElement)).toBe(2)
  },
})

/**
 * A switch that is on and can't be used. The track is a faint tint of black (white in dark),
 * and the check stays in the knob.
 *
 * @summary a switch that is on and can't be used
 */
export const OnAndDisabled = meta.story({
  name: 'On and disabled',
  tags: HIDDEN,
  args: { disabled: true, on: true },
  play: async ({ canvas, canvasElement }) => {
    const control = canvas.getByRole('switch', { name: 'Show NSFW content' })
    const { knob, track } = parts(canvasElement)
    await expect(control).toBeDisabled()
    await expect(control).toHaveAttribute('aria-checked', 'true')
    await expectFill(track, byTheme('rgba(0, 0, 0, 0.247)', 'rgba(255, 255, 255, 0.247)'))
    await expectFill(knob, byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'))
    await expect(getComputedStyle(control.firstElementChild!).opacity).toBe('0.5')
    await expect(slide(canvasElement)).toBe(18)
    await expect(knob.querySelector('svg')).not.toBeNull()
  },
})

/**
 * A switch with a line that explains the setting. It sits under the label, and a screen reader
 * reads it after the name.
 *
 * @summary a switch with a line of explanation under its label
 */
export const WithDescription = meta.story({
  name: 'With description',
  tags: HIDDEN,
  args: {
    description: 'Posts marked 18+ show in your feeds. You must be 18 or older.',
    on: true,
  },
  play: async ({ canvas }) => {
    const control = canvas.getByRole('switch', { name: 'Show NSFW content' })
    await expect(control).toHaveAccessibleDescription(
      'Posts marked 18+ show in your feeds. You must be 18 or older.',
    )
    await expectTapArea(control)
  },
})

/**
 * A label too long for one line. It wraps, the row grows, and the track keeps its 48x32 size.
 *
 * @summary a switch whose long label wraps
 */
export const LongLabel = meta.story({
  name: 'Long label',
  args: {
    description: 'Applies to every community you browse, including the ones you moderate.',
    label: 'Blur pictures and videos in communities marked as not safe for work until I tap them',
    on: true,
  },
  play: async ({ canvas, canvasElement }) => {
    const control = canvas.getByRole('switch')
    const { track } = parts(canvasElement)
    await expect(control.scrollWidth).toBeLessThanOrEqual(control.clientWidth)
    await expect(boxOf(track)).toEqual({ width: 48, height: 32 })
    await expect(boxOf(control).height).toBeGreaterThan(44)
    // The track stays at the row's end, however tall the row grows.
    await expect(
      Math.round(control.getBoundingClientRect().right - track.getBoundingClientRect().right),
    ).toBe(0)
  },
})

/**
 * A switch on a right-to-left page. The knob starts at the right edge and, when on, has slid
 * 16px to the left.
 *
 * @summary an on switch on a right-to-left page
 */
export const RightToLeft = meta.story({
  name: 'Right to left',
  tags: HIDDEN,
  args: { on: true },
  decorators: [
    (Story) => (
      <div dir="rtl">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const { knob, track } = parts(canvasElement)
    const t = track.getBoundingClientRect()
    const k = knob.getBoundingClientRect()
    await expect(Math.round(k.left - t.left)).toBe(2)
    await expect(Math.round(t.right - k.right)).toBe(18)
  },
})

/** The hovered switch, off and on. The track darkens a step, and nothing hovers on a touch screen. */
export const Hover = meta.story({
  tags: HIDDEN,
  render: (args) => (
    <>
      <Switch {...args} label="Off" />
      <Switch {...args} label="On" on />
    </>
  ),
  play: async ({ canvas, canvasElement }) => {
    const tracks = [...canvasElement.querySelectorAll<HTMLElement>('[aria-hidden="true"]')]
    if (!(await hoverWithMouse(canvas.getByRole('switch', { name: 'Off' })))) return
    await expectFill(tracks[0]!, byTheme('rgb(151, 175, 188)', 'rgb(72, 84, 91)'))
    await hoverWithMouse(canvas.getByRole('switch', { name: 'On' }))
    await expectFill(tracks[1]!, byTheme('rgb(33, 39, 42)', 'rgb(139, 162, 173)'))
  },
})

/** The hovered switch while it can't be used: nothing changes. */
export const HoverDisabled = meta.story({
  name: 'Hover, disabled',
  tags: HIDDEN,
  args: { disabled: true },
  play: async ({ canvas, canvasElement }) => {
    const { track } = parts(canvasElement)
    if (!(await hoverWithMouse(canvas.getByRole('switch')))) return
    await expectFill(track, byTheme('rgb(248, 248, 248)', 'rgb(19, 19, 19)'))
  },
})

/** The switch reached with the Tab key: a 2px ring in the focus color, 2px off the row. */
export const Focused = meta.story({
  tags: HIDDEN,
  play: async ({ canvas, userEvent }) => {
    const control = canvas.getByRole('switch')
    await userEvent.tab()
    await expect(control).toHaveFocus()
    await expect(getComputedStyle(control).outlineStyle).toBe('solid')
    await expect(getComputedStyle(control).outlineWidth).toBe('2px')
    await expect(getComputedStyle(control).outlineOffset).toBe('2px')
    await expect(getComputedStyle(control).outlineColor).toBe(
      byTheme('rgb(1, 102, 141)', 'rgb(2, 185, 251)'),
    )
  },
})

/**
 * A switch kept by the story, so a press, Enter or Space turns it over. The atom only displays:
 * the story's own state changes `on`.
 */
export const Toggle = meta.story({
  tags: HIDDEN,
  render: function Render(args) {
    const [on, setOn] = useState(args.on)
    return (
      <Switch
        {...args}
        on={on}
        onClick={(event) => {
          args.onClick?.(event)
          setOn((value) => !value)
        }}
      />
    )
  },
  play: async ({ args, canvas, canvasElement, userEvent }) => {
    const control = canvas.getByRole('switch')
    await userEvent.click(control)
    await expect(control).toHaveAttribute('aria-checked', 'true')
    await atRest(control)
    await waitFor(() => expect(slide(canvasElement)).toBe(18))
    await userEvent.keyboard('{Enter}')
    await expect(control).toHaveAttribute('aria-checked', 'false')
    await userEvent.keyboard(' ')
    await expect(control).toHaveAttribute('aria-checked', 'true')
    await expect(args.onClick).toHaveBeenCalledTimes(3)
    await atRest(control)
    await waitFor(() => expect(slide(canvasElement)).toBe(18))
  },
})

/** Inside a form, a press, Enter or Space submits it, with the switch's own name and value. */
export const InAForm = meta.story({
  name: 'In a form',
  tags: HIDDEN,
  args: { name: 'nsfw', value: 'toggle' },
  render: function Render(args) {
    const [last, setLast] = useState('none')
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
          setLast(`${submitter.name}=${submitter.value}`)
        }}
      >
        <Switch {...args} />
        <output>{last}</output>
      </form>
    )
  },
  play: async ({ canvas, userEvent }) => {
    const control = canvas.getByRole('switch')
    await userEvent.click(control)
    await expect(canvas.getByRole('status')).toHaveTextContent('nsfw=toggle')
  },
})

/** Off and on in the four states. Pressed stretches the knob to 36px. */
export const AllStates = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { ...FORCED_STATES, layout: 'padded', table: true },
  play: async ({ canvasElement }) => {
    if (comparesLooks()) {
      // A press or hover starts a 0.3s slide, and a picture taken during it would differ run to run.
      const still = document.createElement('style')
      still.textContent = '*, *::before, *::after { transition: none !important; }'
      document.head.append(still)
    }
    // The pressed knobs are checked even while a picture is missing, so only the picture fails.
    let looks: unknown
    try {
      await expectApprovedLook(canvasElement, 'switch-all-states', { pressed: false })
    } catch (error) {
      looks = error
    }
    if (comparesLooks()) {
      const pressed = canvasElement.querySelectorAll<HTMLElement>(
        '[data-state="pressed"] [role="switch"] [aria-hidden="true"] > span',
      )
      await expect(pressed).toHaveLength(2)
      for (const knob of pressed) await expect(boxOf(knob)).toEqual({ width: 36, height: 28 })
    }
    if (looks) throw looks
  },
  render: () => {
    const states = ['Normal', 'Pressed', 'Focused', 'Disabled']
    return (
      <StateTable
        columns={states}
        note="Off is blue-gray and on is black (light blue-gray in dark). Pressed stretches the knob to 36px, and a switch that can't be used never does."
        rows={[false, true].map((on) => ({
          label: on ? 'On' : 'Off',
          cells: states.map((state) => (
            <div key={state} style={{ inlineSize: 200 }}>
              <Switch disabled={state === 'Disabled'} label="Label" on={on} />
            </div>
          )),
        }))}
        title="Switch"
      />
    )
  },
})
