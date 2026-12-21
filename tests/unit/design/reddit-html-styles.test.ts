import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('components/reddit-html.module.css', 'utf8')
const rule = (selector: string) =>
  new RegExp(`${selector.replace(/[[\]]/g, '\\$&')} \\{([^{}]*)\\}`).exec(css)?.[1] ?? ''

describe('reddit-html.module.css', () => {
  it('scrolls a table in its focusable wrapper, not in the table', () => {
    expect(rule('& [data-table-scroll]')).toMatch(/overflow-x: auto/)
    expect(rule('& table')).not.toMatch(/overflow|display: block/)
  })

  it('keeps its spoiler rule weaker than the design look inside FormattedText', () => {
    expect(css).toContain('& :where([data-spoiler])')
    expect(css).not.toMatch(/& \[data-spoiler\]/)
  })
})
