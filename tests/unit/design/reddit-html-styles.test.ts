import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('components/design/ui/formatted-text.module.css', 'utf8')
const rule = (selector: string) =>
  new RegExp(`${selector.replace(/[[\]\\]/g, '\\$&')} \\{([^{}]*)\\}`).exec(css)?.[1] ?? ''

describe('the styles of Reddit HTML', () => {
  it('scrolls a table in its focusable wrapper, not in the table', () => {
    expect(rule('& [data-table-scroll]')).toMatch(/overflow-x: auto/)
    const tables = [...css.matchAll(/& table \{([^{}]*)\}/g)].map((match) => match[1])
    expect(tables).toHaveLength(2)
    for (const table of tables) expect(table).not.toMatch(/overflow(-[xy])?:|display: block/)
  })

  it('adds no specificity, so the more exact design rules still win', () => {
    expect(css).toContain('& :where([data-reddit-html]) {')
  })
})
