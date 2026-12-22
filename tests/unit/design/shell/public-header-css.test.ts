import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const css = readFileSync(
  fileURLToPath(
    new URL('../../../../components/design/shell/public-header.module.css', import.meta.url),
  ),
  'utf8',
)

describe('the public header in forced colors', () => {
  it('underlines the current page, because the fill that marks it is dropped', () => {
    expect(css).toMatch(
      /@media \(forced-colors: active\) \{\s*\.nav a\[aria-current='page'\] \{\s*text-decoration: underline;/,
    )
  })
})

describe('the public header over the page', () => {
  it('scrolls away with no line under it, so the glow shows through', () => {
    expect(css).not.toContain('sticky')
    expect(css).not.toContain('border-block-end')
    expect(css).not.toContain('background: var(--surface-page)')
  })
})
