import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(process.cwd(), 'components/design/ui/menu-panel.module.css'), 'utf8')

/** The text between the braces of the rule that starts at `selector`, with whitespace squeezed. */
function bodyOf(source: string, selector: string, from = 0) {
  const start = source.indexOf(selector, from)
  expect(start, `${selector} is in menu-panel.module.css`).toBeGreaterThan(-1)
  let depth = 0
  const open = source.indexOf('{', start)
  for (let index = open; index < source.length; index++) {
    if (source[index] === '{') depth++
    if (source[index] === '}' && --depth === 0) {
      return source
        .slice(open + 1, index)
        .replace(/\s+/g, ' ')
        .trim()
    }
  }
  throw new Error(`${selector} never closes`)
}

describe('menu panel small-menu rules', () => {
  it('declares the same look for the anchored menu from 768px and the dropdown under 768px', () => {
    const wide = css.indexOf(
      '@media (width >= 768px) {',
      css.indexOf('@supports (position-area: block-end)'),
    )
    const narrow = css.indexOf('@media (width < 768px) {', wide)
    const shared = bodyOf(css, '.anchored,\n      .dropdown', wide)
    const dropdownOnly = bodyOf(css, '.dropdown', narrow)
    expect(shared.length).toBeGreaterThan(200)
    expect(dropdownOnly).toBe(shared)
  })
})
