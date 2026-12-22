import { useState } from 'react'
import { expect, fn } from 'storybook/test'

import preview from '@/.storybook/preview'
import { ThemeChoice } from '@/components/design/settings/theme-choice'
import { QuickSettingsMenu } from '@/components/design/shell/quick-settings-menu'
import { menuIn, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import { boxOf, byTheme, expectSteadyLook } from '@/components/design/story/play'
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
 * 44px radio rows.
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
  tags: HIDDEN,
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
  tags: HIDDEN,
  args: { value: 'dark' },
  play: async ({ canvasElement }) => {
    const radios = await expectGroup(canvasElement)
    await expect(radios[2]).toBeChecked()
    await expectSteadyLook(canvasElement, 'theme-choice-dark')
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

/**
 * As the server draws it, before scripts run: each row is covered by a submit button that posts
 * its mode, and looks the same.
 */
export const BeforeScripts = meta.story({
  name: 'Before scripts',
  tags: HIDDEN,
  render: (args) => (
    <form
      action="/settings"
      method="post"
      onSubmit={(event) => {
        event.preventDefault()
        const { submitter } = event.nativeEvent as SubmitEvent
        event.currentTarget.dataset.sent = (submitter as HTMLButtonElement).value
      }}
    >
      <ThemeChoice {...args} submitName="pick" />
    </form>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const radios = await expectGroup(canvasElement)
    const row = radios[2]!.closest('label')!.getBoundingClientRect()
    const top = document.elementFromPoint(row.left + row.width / 2, row.top + row.height / 2)
    await expect(top).toHaveAttribute('value', 'dark')
    await userEvent.click(top as HTMLElement)
    await expect(canvasElement.querySelector('form')).toHaveAttribute('data-sent', 'dark')
    await expectSteadyLook(canvasElement, 'theme-choice-default')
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
  tags: HIDDEN,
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
