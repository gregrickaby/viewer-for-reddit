import { expect } from 'storybook/test'

/**
 * What every whole screen holds to: no sideways scroll, the headings it should have, and a name
 * on each link and button. `framed` is a page that brings its own header, main and footer.
 */
export async function expectScreen(
  root: HTMLElement,
  { h1 = 1, framed = false }: { h1?: number; framed?: boolean } = {},
) {
  const page = root.ownerDocument.documentElement
  await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth)
  await expect(root.querySelectorAll('h1')).toHaveLength(h1)
  for (const control of root.querySelectorAll('a, button')) {
    await expect(control).toHaveAccessibleName()
  }
  if (!framed) return
  for (const landmark of [':scope header', 'main', 'footer']) {
    await expect(root.querySelectorAll(landmark)).toHaveLength(1)
  }
}

/** A story's `beforeEach` for a browser whose text size is 200%. It puts the size back after. */
export function atLargeText() {
  const { style } = document.documentElement
  style.fontSize = '200%'
  return () => {
    style.removeProperty('font-size')
  }
}

/** In a column as wide as a 375px phone, no heading, link or button reaches past either side. */
export async function expectFitsPhone(root: HTMLElement) {
  root.style.inlineSize = '375px'
  try {
    const frame = root.getBoundingClientRect()
    for (const element of root.querySelectorAll('h1, h2, a, button')) {
      const box = element.getBoundingClientRect()
      if (!box.width) continue
      const name = element.textContent.trim()
      await expect(box.left, name).toBeGreaterThanOrEqual(frame.left)
      await expect(box.right, name).toBeLessThanOrEqual(frame.right)
    }
  } finally {
    root.style.removeProperty('inline-size')
  }
}
