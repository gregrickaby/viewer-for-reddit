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
