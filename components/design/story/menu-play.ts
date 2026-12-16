import { expect, waitFor } from 'storybook/test'

import { boxOf, byTheme, clickAt, expectTapArea } from '@/components/design/story/play'

/** A handler that does nothing, for rows in stories. */
export function noop() {}

/** True where the browser can tether the panel to its button, so a wide screen shows a small menu. */
export function canAnchor(): boolean {
  return CSS.supports('position-area', 'block-end')
}

/** True when the panel is the small menu under its button, not the sheet at the bottom. */
export function isAnchored(): boolean {
  return matchMedia('(width >= 768px)').matches && canAnchor()
}

/** The panel's sheet: the box with the title and the body, first inside the panel. */
export function sheetOf(panel: HTMLElement) {
  return panel.firstElementChild as HTMLElement
}

/** The first menu in the canvas: its button and its panel. */
export function menuIn(root: HTMLElement) {
  const trigger = root.querySelector<HTMLElement>(
    'button[popovertarget]:not([popovertargetaction])',
  )!
  const panel = root.querySelector<HTMLElement>('[popover]')!
  return { panel, trigger }
}

/**
 * Opens the menu with a press on its button, as a person does, so the browser anchors the panel
 * to it. A menu that is already open is left alone, because a second press would close it.
 */
export async function openMenu(root: HTMLElement) {
  const { panel, trigger } = menuIn(root)
  if (!panel.matches(':popover-open')) {
    // A real mouse press when the test browser has one, so focus lands as it does for a person.
    const { top, left, width, height } = trigger.getBoundingClientRect()
    if (!(await clickAt(left + width / 2, top + height / 2))) trigger.click()
  }
  await waitFor(() => expect(panel.matches(':popover-open')).toBe(true))
  // The sheet slides up, so wait for it to stop before measuring.
  const sheet = sheetOf(panel)
  await waitFor(() => expect(getComputedStyle(sheet).transform).toBe('none'))
  return { panel, trigger }
}

const RGB = {
  panel: ['rgb(255, 255, 255)', 'rgb(24, 28, 31)'],
  scrim: 'rgba(0, 0, 0, 0.6)',
} as const

/**
 * Checks the open panel. Under 768px it is a sheet on the bottom edge: rounded top corners, the
 * title at the left, a 36px round gray close button at the right, a line under them, 44px rows
 * with a 20px icon in a 24px slot and a 16px label, and a dimmed page made by a full-screen scrim button. From 768px it is a small menu under the
 * button with its end edge on the button's, fully on screen, without the close button.
 */
export async function expectOpenPanel(canvasElement: HTMLElement) {
  const { panel, trigger } = await openMenu(canvasElement)
  const sheet = sheetOf(panel)
  const style = getComputedStyle(sheet)
  const rect = sheet.getBoundingClientRect()
  await expect(panel).toBeVisible()
  await expect(rect.left).toBeGreaterThanOrEqual(0)
  await expect(rect.top).toBeGreaterThanOrEqual(0)
  await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
  await expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight)
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  )
  await expect(style.backgroundColor).toBe(byTheme(RGB.panel[0], RGB.panel[1]))
  await expect(style.fontSize).toBe('16px')
  const title = panel.querySelector('[id$="-title"]')!
  const close = sheet.querySelector<HTMLElement>('button[popovertargetaction="hide"]')!
  await expect(getComputedStyle(title).color).toBe(byTheme('rgb(51, 61, 66)', 'rgb(183, 202, 212)'))
  const rows = [...panel.querySelectorAll<HTMLElement>('li > :is(a, button), li form button')]
  await expect(rows.length).toBeGreaterThan(2)

  if (isAnchored()) {
    const button = trigger.getBoundingClientRect()
    await expect(Math.abs(rect.right - button.right)).toBeLessThanOrEqual(1)
    await expect(rect.top >= button.bottom || rect.bottom <= button.top).toBe(true)
    await expect(rect.width).toBeGreaterThanOrEqual(192)
    await expect(style.borderTopLeftRadius).toBe('8px')
    await expect(getComputedStyle(panel).position).toBe('fixed')
    await expect(getComputedStyle(close).display).toBe('none')
    await expect(title.getBoundingClientRect().left).toBeGreaterThan(rect.left)
    for (const row of rows) await expect(boxOf(row).height).toBeGreaterThanOrEqual(40)
  } else {
    await expect(rect.left).toBe(0)
    await expect(rect.width).toBe(window.innerWidth)
    await expect(Math.round(rect.bottom)).toBe(window.innerHeight)
    await expect(style.borderTopLeftRadius).toBe('16px')
    await expect(style.borderTopRightRadius).toBe('16px')
    await expect(style.borderBottomLeftRadius).toBe('0px')
    await expect(boxOf(close)).toEqual({ width: 36, height: 36 })
    await expect(getComputedStyle(close).borderRadius).toBe('999px')
    await expect(getComputedStyle(close).backgroundColor).toBe(
      byTheme('rgb(229, 235, 238)', 'rgb(42, 50, 54)'),
    )
    await expect(title.getBoundingClientRect().right).toBeLessThan(
      close.getBoundingClientRect().left,
    )
    await expect(Math.round(rect.right - close.getBoundingClientRect().right)).toBe(16)
    const head = title.parentElement!
    await expect(getComputedStyle(head).borderBottomWidth).toBe('1px')
    await expect(getComputedStyle(title).fontWeight).toBe('600')
    await expectTapArea(close)
    // Rows are 44px tall and as wide as the panel, so the row is the tap area.
    for (const row of rows) {
      await expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
      await expect(row.getBoundingClientRect().width).toBeGreaterThan(rect.width - 40)
    }
  }
  // A 20px glyph in a 24px slot, so the label stays where it was.
  for (const icon of panel.querySelectorAll('li svg')) {
    await expect(boxOf(icon)).toEqual({ width: 20, height: 20 })
    await expect(boxOf(icon.parentElement!)).toEqual({ width: 24, height: 24 })
  }
}
