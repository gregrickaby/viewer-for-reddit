import { useState } from 'react'
import { expect, fn, waitFor } from 'storybook/test'

import preview from '@/.storybook/preview'
import { QuickSettingsMenu } from '@/components/design/quick-settings-menu'
import { isAnchored, menuIn, openMenu } from '@/components/design/story/menu-play'
import { MenuStage } from '@/components/design/story/menu-stage'
import {
  boxOf,
  byTheme,
  expectApprovedLook,
  expectTapArea,
  interact,
  pressKey,
  withMoves,
} from '@/components/design/story/play'
import { Switch } from '@/components/design/switch'

const HIDDEN = ['!dev', '!autodocs', '!manifest']

const meta = preview.meta({
  title: 'Molecules/Quick settings menu',
  component: QuickSettingsMenu,
  parameters: { layout: 'fullscreen' },
})

const onSubmitSpy = fn<(name: string) => void>()

const ICON = ['rgb(24, 28, 31)', 'rgb(219, 228, 233)'] as const
const TRACK_ON = ['rgb(0, 0, 0)', 'rgb(151, 175, 188)'] as const

interface Rows {
  dark: boolean
  blur: boolean
  /** Called once for each form that is submitted. */
  onSubmit?: (name: string) => void
  darkLabel?: string
  blurLabel?: string
}

/**
 * The two switches, each in its own form as a page makes them. A press flips the switch in place
 * and stops the browser from leaving the story.
 */
function Rows({
  dark,
  blur,
  onSubmit,
  darkLabel = 'Dark mode',
  blurLabel = 'Blur NSFW media',
}: Rows) {
  const [state, setState] = useState({ dark, blur })
  const row = (name: 'dark' | 'blur', label: string) => (
    <form
      action="/settings"
      method="post"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit?.(name)
        setState((current) => ({ ...current, [name]: !current[name] }))
      }}
    >
      <Switch label={label} name={name} on={state[name]} value="toggle" />
    </form>
  )
  return (
    <>
      {row('dark', darkLabel)}
      {row('blur', blurLabel)}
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

/** The open panel: titled Settings, two switches, inside the screen, and nothing cut off. */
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
  await expect(switches.map((item) => item.textContent)).toEqual(['Dark mode', 'Blur NSFW media'])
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
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-1">
        <Rows blur={false} dark={false} />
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
 * The panel open with both switches off, titled Settings. A sheet at the bottom on a phone, a
 * small menu under the gear from 768px. The knobs sit at the start of their tracks.
 *
 * @summary the panel open with both switches off
 */
export const OpenBothOff = meta.story({
  name: 'Open, both off',
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-2">
        <Rows blur={false} dark={false} />
      </QuickSettingsMenu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { switches } = await expectPanel(canvasElement)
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
 * The panel open with both switches on: the tracks are filled and each knob shows a check.
 *
 * @summary the panel open with both switches on
 */
export const OpenBothOn = meta.story({
  name: 'Open, both on',
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-3">
        <Rows blur dark />
      </QuickSettingsMenu>
    </MenuStage>
  ),
  play: async ({ canvasElement }) => {
    const { switches } = await expectPanel(canvasElement)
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
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-4">
        <Rows
          blur
          blurLabel="Blur pictures and videos in communities marked as not safe for work until I tap them"
          dark={false}
          darkLabel="Use the dark theme on every page, including the pages that open over this one"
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
    for (const item of panel.querySelectorAll<HTMLElement>('[role="switch"]')) {
      await expect(boxOf(item).height).toBeGreaterThan(44)
      await expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth)
      await expect(item.getBoundingClientRect().right).toBeLessThanOrEqual(rect.right)
      const label = item.querySelector<HTMLElement>('[id]')!
      await expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
    }
  },
})

/**
 * Opened by keyboard, the panel keeps working as people use it: flipping a switch submits its
 * form once, leaves the panel open and keeps focus on the switch. Escape closes the panel and
 * puts focus back on the gear.
 */
export const KeyboardFlip = meta.story({
  name: 'Keyboard flip',
  tags: HIDDEN,
  render: () => (
    <MenuStage>
      <QuickSettingsMenu id="quick-settings-story-5">
        <Rows blur={false} dark={false} onSubmit={onSubmitSpy} />
      </QuickSettingsMenu>
    </MenuStage>
  ),
  play: withMoves(async ({ canvasElement }) => {
    onSubmitSpy.mockClear()
    const { panel, trigger } = menuIn(canvasElement)
    trigger.focus()
    await interact(async () => {
      if (!(await pressKey('Enter'))) trigger.click()
      await panelIsOpen(panel, true)
      const dark = panel.querySelector<HTMLElement>('[role="switch"]')!
      dark.focus()
      await expect(dark).toHaveAttribute('aria-checked', 'false')
      if (!(await pressKey('Enter'))) dark.click()
      await waitFor(() => expect(dark).toHaveAttribute('aria-checked', 'true'))
      await expect(onSubmitSpy).toHaveBeenCalledTimes(1)
      await expect(onSubmitSpy).toHaveBeenCalledWith('dark')
      await expect(panel.matches(':popover-open')).toBe(true)
      await expect(document.activeElement).toBe(dark)
      if (await pressKey('Escape')) {
        await panelIsOpen(panel, false)
        await expect(document.activeElement).toBe(trigger)
      }
    })
  }),
})
