import { useState } from 'react'
import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { ThemeChoice } from '@/components/design/settings/theme-choice'
import { QuickSettingsMenu } from '@/components/design/shell/quick-settings-menu'
import { menuIn, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { boxOf, byTheme, expectSteadyLook, expectTapArea } from '@/components/design/story/play'
import { Button } from '@/components/design/ui/button'
import { Switch } from '@/components/design/ui/switch'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Molecules/Theme choice',
  component: ThemeChoice,
  args: { name: 'theme', value: 'system' },
  decorators: [
    (Story) => (
      <div style={{ inlineSize: 320 }}>
        <Story />
      </div>
    ),
  ],
})

const LABELS = ['Match my device', 'Light', 'Dark']

async function expectGroup(root: HTMLElement) {
  const group = root.querySelector('fieldset')!
  await expect(group).toHaveAccessibleName('Display mode')
  const radios = [...root.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
  await expect(radios.map((radio) => radio.closest('label')!.textContent)).toEqual(LABELS)
  await expect(radios.map((radio) => radio.value)).toEqual(['system', 'light', 'dark'])
  for (const radio of radios) {
    await expect(radio).toHaveAttribute('name', 'theme')
    await expect(boxOf(radio.closest('label')!).height).toBe(44)
  }
  return radios
}

/**
 * The group with "Match my device" picked: a fieldset with the legend "Display mode" over three
 * 44px radio rows. There is no Save button unless the page passes one.
 *
 * @summary the display mode group, following the device
 */
export const Default = meta.story({
  play: async ({ canvas, canvasElement }) => {
    const radios = await expectGroup(canvasElement)
    await expect(radios[0]).toBeChecked()
    await expect(canvas.queryByRole('button')).toBeNull()
    await expect(getComputedStyle(canvas.getByText('Display mode')).color).toBe(
      byTheme('rgb(24, 28, 31)', 'rgb(238, 241, 243)'),
    )
    await expectSteadyLook(canvasElement, 'theme-choice-default')
  },
})

/**
 * Light picked.
 *
 * @summary the display mode group, light
 */
export const Light = meta.story({
  args: { value: 'light' },
  play: async ({ canvasElement }) => {
    const radios = await expectGroup(canvasElement)
    await expect(radios[1]).toBeChecked()
    await expect(radios.filter((radio) => radio.checked)).toHaveLength(1)
  },
})

/**
 * Dark picked.
 *
 * @summary the display mode group, dark
 */
export const Dark = meta.story({
  args: { value: 'dark' },
  play: async ({ canvasElement }) => {
    const radios = await expectGroup(canvasElement)
    await expect(radios[2]).toBeChecked()
    await expectSteadyLook(canvasElement, 'theme-choice-dark')
  },
})

/**
 * With the Save button the page shows only without script. It sits under the radios in the same
 * form.
 *
 * @summary the group with a Save button
 */
export const WithSave = meta.story({
  name: 'With Save',
  args: { saveSlot: <Button type="submit">Save</Button> },
  play: async ({ canvas, canvasElement }) => {
    const radios = await expectGroup(canvasElement)
    const save = canvas.getByRole('button', { name: 'Save' })
    await expect(save).toHaveAttribute('type', 'submit')
    await expectTapArea(save)
    await expect(save.getBoundingClientRect().top).toBeGreaterThan(
      radios[2]!.getBoundingClientRect().bottom,
    )
    await expectSteadyLook(canvasElement, 'theme-choice-with-save')
  },
})

/** Picking an option calls `onChange` with its value, and the keyboard moves the pick. */
export const PickAnother = meta.story({
  name: 'Pick another',
  tags: HIDDEN,
  args: { onChange: fn() },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByText('Dark'))
    await expect(canvas.getByRole('radio', { name: 'Dark' })).toBeChecked()
    await expect(args.onChange).toHaveBeenLastCalledWith('dark')
    await userEvent.keyboard('{ArrowUp}')
    await expect(canvas.getByRole('radio', { name: 'Light' })).toBeChecked()
    await expect(args.onChange).toHaveBeenLastCalledWith('light')
  },
})

/** Posted without script, the form sends the picked value under the field name. */
export const Submit = meta.story({
  tags: HIDDEN,
  args: { value: 'light', saveSlot: <Button type="submit">Save</Button> },
  render: function Render(args) {
    const [sent, setSent] = useState('none')
    return (
      <form
        action="/settings"
        method="post"
        onSubmit={(event) => {
          event.preventDefault()
          setSent(String(new FormData(event.currentTarget).get('theme')))
        }}
      >
        <ThemeChoice {...args} />
        <output>{sent}</output>
      </form>
    )
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText('Dark'))
    await userEvent.click(canvas.getByRole('button', { name: 'Save' }))
    await expect(canvas.getByRole('status')).toHaveTextContent('dark')
  },
})

function BlurRow() {
  const [on, setOn] = useState(true)
  return (
    <form
      action="/settings"
      method="post"
      onSubmit={(event) => {
        event.preventDefault()
        setOn((current) => !current)
      }}
    >
      <Switch label="Blur NSFW media" name="blur" on={on} value="toggle" />
    </form>
  )
}

/**
 * The quick settings menu holding the display mode group and the blur switch. A sheet on a
 * phone, a small menu under the gear from 768px.
 *
 * @summary the quick settings menu with the three display modes
 */
export const QuickMenuThreeChoices = meta.story({
  name: 'Quick menu, three choices',
  parameters: { layout: 'fullscreen' },
  decorators: [],
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="theme-choice-menu-1">
        <ThemeChoice name="theme" value="system" />
        <BlurRow />
      </QuickSettingsMenu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const rect = panel.firstElementChild!.getBoundingClientRect()
    await expect(panel.querySelectorAll('input[type="radio"]')).toHaveLength(3)
    await expect(panel.querySelector('[role="switch"]')).toHaveAccessibleName('Blur NSFW media')
    await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
    await expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
    for (const row of panel.querySelectorAll<HTMLElement>('label, [role="switch"]')) {
      await expect(boxOf(row).height).toBeGreaterThanOrEqual(44)
      await expect(row.getBoundingClientRect().right).toBeLessThanOrEqual(rect.right)
    }
    await expect(menuIn(canvasElement).trigger).toBeVisible()
  },
})
