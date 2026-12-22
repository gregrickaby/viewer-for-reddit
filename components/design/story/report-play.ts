import { expect } from 'storybook/test'

import { openMenu, sheetOf } from '@/components/design/story/menu-play'
import { boxOf, byTheme, expectTapArea } from '@/components/design/story/play'

/** The first radio of the panel, the reason rows and the button row, with the sheet around them. */
export function partsOf(panel: HTMLElement) {
  const sheet = sheetOf(panel)
  const form = panel.querySelector('form')
  return {
    sheet,
    form,
    radios: [...panel.querySelectorAll<HTMLInputElement>('input[type="radio"]')],
    footer: form?.lastElementChild as HTMLElement | undefined,
    scroll: panel.querySelector<HTMLElement>('fieldset')?.parentElement as HTMLElement | undefined,
  }
}

/**
 * Opens the report panel with a press on its button and checks what every state shares: the sheet
 * at the bottom of the screen under 768px, or a 480px panel in the middle from 768px, fully on
 * screen, with the title and a round close button, and nothing wider than the screen.
 */
export async function expectReportPanel(canvasElement: HTMLElement) {
  const { panel } = await openMenu(canvasElement)
  const { sheet } = partsOf(panel)
  const rect = sheet.getBoundingClientRect()
  const style = getComputedStyle(sheet)
  await expect(panel).toBeVisible()
  await expect(panel.querySelector('[id$="-title"]')).toHaveTextContent(/^(Report|Hide) post$/)
  await expect(rect.left).toBeGreaterThanOrEqual(0)
  await expect(rect.top).toBeGreaterThanOrEqual(0)
  await expect(rect.right).toBeLessThanOrEqual(window.innerWidth)
  await expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight)
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  )
  await expect(style.backgroundColor).toBe(byTheme('rgb(255, 255, 255)', 'rgb(24, 28, 31)'))
  await expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
  const close = sheet.querySelector<HTMLElement>('button[aria-label="Close"]')!
  await expect(boxOf(close)).toEqual({ width: 36, height: 36 })
  await expectTapArea(close)
  if (matchMedia('(width >= 768px)').matches) {
    await expect(rect.width).toBe(480)
    // Centered in the area the panel's dialog covers: with a classic scrollbar, the page's
    // reserved gutter isn't part of it, and the page centers in the same area.
    const area = panel.getBoundingClientRect()
    await expect(
      Math.abs(rect.left + rect.width / 2 - (area.left + area.width / 2)),
    ).toBeLessThanOrEqual(1)
    await expect(
      Math.abs(rect.top + rect.height / 2 - (area.top + area.height / 2)),
    ).toBeLessThanOrEqual(1)
    // The dialog covers the body's width, or the window's when the page shows no scrollbar.
    await expect(area.width).toBe(document.body.getBoundingClientRect().width)
    await expect(style.borderBottomLeftRadius).toBe('16px')
  } else {
    await expect(rect.left).toBe(0)
    await expect(rect.width).toBe(window.innerWidth)
    await expect(Math.round(rect.bottom)).toBe(window.innerHeight)
    await expect(style.borderTopLeftRadius).toBe('16px')
    await expect(style.borderBottomLeftRadius).toBe('0px')
  }
  return { panel, ...partsOf(panel) }
}
