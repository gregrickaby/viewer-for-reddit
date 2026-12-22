import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { ScrollTopButton } from '@/components/design/shell/scroll-top-button'
import { boxOf, byTheme, expectApprovedLook } from '@/components/design/story/play'
import { FORCED_STATES } from '@/components/design/story/pseudo-states'
import { sampleImage } from '@/components/design/story/sample-media'
import { StateTable } from '@/components/design/story/state-table'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const photo = sampleImage('4-3')

const meta = preview.meta({
  title: 'Atoms/Scroll to top',
  component: ScrollTopButton,
  args: { onClick: fn(), shown: true },
})

/**
 * The shown button: a 44px circle with an up arrow, white in light and near-black in dark.
 *
 * @summary the shown scroll to top button
 */
export const Shown = meta.story({
  tags: HIDDEN,
  play: async ({ canvas }) => {
    const button = canvas.getByRole('button', { name: 'Scroll to top' })
    await expect(button).toHaveAttribute('data-shown', 'true')
    await expect(button.hasAttribute('inert')).toBe(false)
    await expect(boxOf(button)).toEqual({ width: 44, height: 44 })
    await expect(boxOf(button.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
    await expect(getComputedStyle(button).backgroundColor).toBe(
      byTheme('rgb(255, 255, 255)', 'rgb(14, 17, 19)'),
    )
  },
})

/**
 * The button over the lower corner of a picture. The page places it; the button only shows or
 * hides itself.
 *
 * @summary the button over a photo
 */
export const OverAPhoto = meta.story({
  name: 'Over a photo',
  render: (args) => (
    <div style={{ position: 'relative', width: 320 }}>
      {/* oxlint-disable-next-line nextjs/no-img-element -- a plain sample photo to show the button over */}
      <img
        alt={photo.alt}
        height={photo.height}
        src={photo.src}
        style={{ display: 'block', height: 'auto', width: '100%' }}
        width={photo.width}
      />
      <div style={{ insetBlockEnd: 16, insetInlineEnd: 16, position: 'absolute' }}>
        <ScrollTopButton {...args} />
      </div>
    </div>
  ),
  play: async ({ canvas }) => {
    const image = canvas.getByAltText(photo.alt)
    const button = canvas.getByRole('button', { name: 'Scroll to top' })
    await expect(image).toBeVisible()
    await expect(button).toBeVisible()
    const frame = image.getBoundingClientRect()
    const box = button.getBoundingClientRect()
    await expect(Math.round(frame.right - box.right)).toBe(16)
    await expect(Math.round(frame.bottom - box.bottom)).toBe(16)
  },
})

/**
 * Hidden: the button is inert, so it is not focusable or in the accessibility tree.
 *
 * @summary the hidden scroll to top button
 */
export const Hidden = meta.story({
  args: { shown: false },
  tags: HIDDEN,
  play: async ({ canvas, canvasElement, userEvent }) => {
    const button = canvasElement.querySelector('button')!
    await expect(button).toHaveAttribute('data-shown', 'false')
    await expect(button).toHaveAttribute('inert')
    await expect(canvas.queryByRole('button')).toBeNull()
    await userEvent.tab()
    await expect(button).not.toHaveFocus()
    button.focus()
    await expect(button).not.toHaveFocus()
  },
})

/**
 * The button in normal, pressed and focused states.
 *
 * @summary the button in its states
 */
export const States = meta.story({
  name: 'All states',
  tags: ['!manifest'],
  parameters: { ...FORCED_STATES },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('tbody button')).toHaveLength(3)
    await expectApprovedLook(canvasElement, 'scroll-top-button-states')
  },
  render: (args) => {
    const states = ['Normal', 'Pressed', 'Focused']
    return (
      <StateTable
        columns={states}
        note="The page color, with a light gray tint when hovered or pressed, and a focus ring."
        rows={[
          {
            label: 'Button',
            cells: states.map((state) => (
              <ScrollTopButton key={state} onClick={args.onClick} shown />
            )),
          },
        ]}
        title="Scroll to top"
      />
    )
  },
})

/**
 * A click, Enter and Space each call `onClick`.
 *
 * @summary the button pressed three times
 */
export const Presses = meta.story({
  tags: HIDDEN,
  args: { onClick: fn(), shown: true },
  play: async ({ args, canvas, userEvent }) => {
    const button = canvas.getByRole('button', { name: 'Scroll to top' })
    await userEvent.click(button)
    await expect(args.onClick).toHaveBeenCalledTimes(1)
    button.focus()
    await userEvent.keyboard('{Enter}')
    await expect(args.onClick).toHaveBeenCalledTimes(2)
    await userEvent.keyboard(' ')
    await expect(args.onClick).toHaveBeenCalledTimes(3)
  },
})
