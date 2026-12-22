import { useState } from 'react'
import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { ThemeChoice } from '@/components/design/settings/theme-choice'
import { QuickSettingsMenu } from '@/components/design/shell/quick-settings-menu'
import { isAnchored, menuIn, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectSameLeftEdge,
  expectTapArea,
  interact,
  pressKey,
  withMoves,
} from '@/components/design/story/play'
import { Switch } from '@/components/design/ui/switch'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Molecules/Quick settings menu',
  component: QuickSettingsMenu,
  parameters: { layout: 'fullscreen' },
})

const onSubmitSpy = fn<(name: string) => void>()
const onThemeSpy = fn<(value: string) => void>()

const ICON = ['rgb(24, 28, 31)', 'rgb(219, 228, 233)'] as const
const TRACK_ON = ['rgb(0, 0, 0)', 'rgb(151, 175, 188)'] as const

interface Rows {
  theme: 'system' | 'light' | 'dark'
  blur: boolean
  /** Called once for each form that is submitted. */
  onSubmit?: (name: string) => void
  /** Called with the mode a person picks. */
  onTheme?: (value: string) => void
  blurLabel?: string
}

/**
 * The display mode group and the blur switch in a form of its own, as a page makes them. A press
 * flips the switch in place and stops the browser from leaving the story.
 */
function Rows({ theme, blur, onSubmit, onTheme, blurLabel = 'Blur NSFW media' }: Rows) {
  const [on, setOn] = useState(blur)
  return (
    <>
      <ThemeChoice name="theme" onChange={onTheme} value={theme} />
      <form
        action="/settings"
        method="post"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit?.('blur')
          setOn((current) => !current)
        }}
      >
        <Switch label={blurLabel} name="blur" on={on} value="toggle" />
      </form>
    </>
  )
}

function panelIsOpen(panel: HTMLElement, open: boolean) {
  return waitFor(() => expect(panel.matches(':popover-open')).toBe(open))
}

/** The gear at rest: icon only, named Settings, with a 44px tap area on touch screens. */
async function expectTrigger(canvasElement: HTMLElement) {
  const { trigger } = menuIn(canvasElement)
  await expect(trigger).toHaveAccessibleName('Settings')
  await expect(trigger).toHaveAttribute('type', 'button')
  await expect(trigger).not.toHaveAttribute('aria-haspopup')
  await expect(trigger).toHaveTextContent('')
  await expect(boxOf(trigger.querySelector('svg')!)).toEqual({ width: 20, height: 20 })
  await expect(getComputedStyle(trigger).color).toBe(byTheme(ICON[0], ICON[1]))
  await expect(boxOf(trigger)).toEqual({ width: 40, height: 40 })
  await expectTapArea(trigger)
  return trigger
}

/**
 * The open panel: titled Settings, the display mode group and the blur switch, inside the
 * screen, nothing cut off, and every row on one left edge.
 */
async function expectPanel(canvasElement: HTMLElement) {
  const { panel, trigger } = await openMenu(canvasElement)
  const sheet = panel.firstElementChild as HTMLElement
  const rect = sheet.getBoundingClientRect()
  await expect(panel).toBeVisible()
  await expect(panel).toHaveAccessibleName('Settings')
  await expect(panel.querySelector('[id$="-title"]')).toHaveTextContent('Settings')
  await expect(panel.querySelector('[role="menu"]')).toBeNull()
  await expect(rect.left).toBeGreaterThanOrEqual(0)
  await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
  await expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight)
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  )
  if (isAnchored()) {
    const button = trigger.getBoundingClientRect()
    await expect(Math.abs(rect.right - button.right)).toBeLessThanOrEqual(1)
    await expect(rect.top >= button.bottom || rect.bottom <= button.top).toBe(true)
  } else {
    await expect(rect.left).toBe(0)
    await expect(rect.width).toBe(window.innerWidth)
  }
  const switches = [...panel.querySelectorAll<HTMLElement>('[role="switch"]')]
  await expect(switches.map((item) => item.textContent)).toEqual(['Blur NSFW media'])
  const radios = [...panel.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
  await expect(radios.map((radio) => radio.closest('label')!.textContent)).toEqual([
    'Match my device',
    'Light',
    'Dark',
  ])
  await expect(panel.querySelector('legend')).toHaveTextContent('Display mode')
  await expectSameLeftEdge([
    panel.querySelector('[id$="-title"]')!,
    panel.querySelector('legend')!,
    ...radios,
    switches[0]!.querySelector('[id]')!,
  ])
  for (const item of switches) {
    await expect(boxOf(item).height).toBeGreaterThanOrEqual(44)
    await expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth)
    await expect(item.getBoundingClientRect().right).toBeLessThanOrEqual(rect.right)
    await expectTapArea(item)
  }
  return { panel, trigger, switches }
}

/**
 * At rest: a plain gear button named Settings, 20px icon in a round 40px button with a 44px tap area on
 * touch screens. The panel is closed.
 *
 * @summary the gear button, closed
 */
export const Closed = meta.story({
  name: 'Closed',
  tags: HIDDEN,
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-1">
        <Rows blur={false} theme="system" />
      </QuickSettingsMenu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    await expectTrigger(canvasElement)
    await expect(menuIn(canvasElement).panel.matches(':popover-open')).toBe(false)
    await expectApprovedLook(canvasElement, 'quick-settings-closed', { forcedStates: false })
  },
})

/**
 * The panel open with "Match my device" picked and the blur switch off, titled Settings. A sheet
 * at the bottom on a phone, a small menu under the gear from 768px. The knob sits at the start
 * of its track.
 *
 * @summary the panel open, following the device, blur off
 */
export const OpenBothOff = meta.story({
  name: 'Open, device and blur off',
  tags: HIDDEN,
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-2">
        <Rows blur={false} theme="system" />
      </QuickSettingsMenu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel, switches } = await expectPanel(canvasElement)
    await expect(panel.querySelector<HTMLInputElement>('input[value="system"]')).toBeChecked()
    for (const item of switches) {
      await expect(item).toHaveAttribute('aria-checked', 'false')
      const track = item.querySelector<HTMLElement>('[aria-hidden="true"]')!
      await expect(boxOf(track)).toEqual({ width: 48, height: 32 })
      await expect(getComputedStyle(track).backgroundColor).toBe(
        byTheme('rgb(164, 189, 202)', 'rgb(61, 73, 78)'),
      )
    }
    await expectApprovedLook(canvasElement, 'quick-settings-open-off', { forcedStates: false })
  },
})

/**
 * The panel open with Dark picked and the blur switch on: the track is filled and the knob shows a
 * check.
 *
 * @summary the panel open with Dark picked and blur on
 */
export const OpenBothOn = meta.story({
  name: 'Open, dark and blur on',
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-3">
        <Rows blur theme="dark" />
      </QuickSettingsMenu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel, switches } = await expectPanel(canvasElement)
    await expect(panel.querySelector<HTMLInputElement>('input[value="dark"]')).toBeChecked()
    for (const item of switches) {
      await expect(item).toHaveAttribute('aria-checked', 'true')
      const track = item.querySelector<HTMLElement>('[aria-hidden="true"]')!
      await expect(item.querySelector('svg')).not.toBeNull()
      await waitFor(() =>
        expect(getComputedStyle(track).backgroundColor).toBe(byTheme(TRACK_ON[0], TRACK_ON[1])),
      )
    }
    await expectApprovedLook(canvasElement, 'quick-settings-open-on', { forcedStates: false })
  },
})

/**
 * Labels too long for one line. They wrap, the rows grow, and nothing is cut off at 390px or in
 * the small menu at its widest.
 *
 * @summary long labels wrap inside the panel
 */
export const LongLabels = meta.story({
  name: 'Long labels',
  tags: HIDDEN,
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-4">
        <Rows
          blur
          blurLabel="Blur pictures and videos in communities marked as not safe for work until I tap them"
          theme="system"
        />
      </QuickSettingsMenu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { panel } = await openMenu(canvasElement)
    const sheet = panel.firstElementChild as HTMLElement
    const rect = sheet.getBoundingClientRect()
    await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
    for (const item of panel.querySelectorAll<HTMLElement>('[role="switch"], label')) {
      await expect(boxOf(item).height).toBeGreaterThanOrEqual(44)
      await expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth)
      await expect(item.getBoundingClientRect().right).toBeLessThanOrEqual(rect.right)
      const label = item.querySelector<HTMLElement>('[id], span')!
      await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
    }
  },
})

/**
 * Opened by keyboard, the panel keeps working as people use it: the arrow keys move the display
 * mode pick, and flipping the switch submits its form once, leaves the panel open and keeps focus
 * on the switch. Escape closes the panel and
 * puts focus back on the gear.
 */
export const KeyboardFlip = meta.story({
  name: 'Keyboard flip',
  tags: HIDDEN,
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-5">
        <Rows blur={false} onSubmit={onSubmitSpy} onTheme={onThemeSpy} theme="system" />
      </QuickSettingsMenu>
    </MenuStage>
  ),
  play: withMoves(async ({ canvasElement }) => {
    onSubmitSpy.mockClear()
    onThemeSpy.mockClear()
    const { panel, trigger } = menuIn(canvasElement)
    trigger.focus()
    await interact(async () => {
      if (!(await pressKey('Enter'))) trigger.click()
      await panelIsOpen(panel, true)
      const device = panel.querySelector<HTMLInputElement>('input[value="system"]')!
      const light = panel.querySelector<HTMLInputElement>('input[value="light"]')!
      device.focus()
      if (!(await pressKey('ArrowDown'))) light.click()
      await waitFor(() => expect(light).toBeChecked())
      await expect(onThemeSpy).toHaveBeenLastCalledWith('light')
      await expect(panel.matches(':popover-open')).toBe(true)
      const blur = panel.querySelector<HTMLElement>('[role="switch"]')!
      blur.focus()
      await expect(blur).toHaveAttribute('aria-checked', 'false')
      if (!(await pressKey('Enter'))) blur.click()
      await waitFor(() => expect(blur).toHaveAttribute('aria-checked', 'true'))
      await expect(onSubmitSpy).toHaveBeenCalledTimes(1)
      await expect(onSubmitSpy).toHaveBeenCalledWith('blur')
      await expect(panel.matches(':popover-open')).toBe(true)
      await expect(document.activeElement).toBe(blur)
      if (await pressKey('Escape')) {
        await panelIsOpen(panel, false)
        await expect(document.activeElement).toBe(trigger)
      }
    })
  }),
})
