import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('components/thread/comment-tree.module.css', 'utf8')

describe('comment-tree.module.css', () => {
  it('hides the Edit summary with scripting on after .action sets its display', () => {
    const action = css.indexOf('  .action {')
    const hide = css.indexOf('  .editSummary {')
    expect(action).toBeGreaterThan(-1)
    expect(hide).toBeGreaterThan(action)
    expect(css.slice(hide)).toMatch(
      /\.editSummary \{\s*@media \(scripting: enabled\) \{\s*display: none;/,
    )
  })
})
