import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const css = readFileSync(
  fileURLToPath(new URL('../../../components/feed/feed.module.css', import.meta.url)),
  'utf8',
)

/** The declarations of one rule, by its exact selector. */
function rule(selector: string): Map<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const block = new RegExp(`^\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css)
  if (!block) throw new Error(`No rule for ${selector}`)
  const declarations = new Map<string, string>()
  for (const match of block[1]!.matchAll(/([a-z-]+):\s*([^;]+);/g)) {
    declarations.set(match[1]!, match[2]!.trim())
  }
  return declarations
}

describe('feed post items', () => {
  it('let the browser skip layout and paint for posts off screen', () => {
    expect(rule('.post').get('content-visibility')).toBe('auto')
  })

  it('remember each post height once it renders, with a placeholder until then', () => {
    expect(rule('.post').get('contain-intrinsic-block-size')).toMatch(/^auto \d+(\.\d+)?rem$/)
  })

  it('leave the width to the list, so a skipped post never widens the page', () => {
    const post = rule('.post')
    expect(post.has('contain-intrinsic-size')).toBe(false)
    expect(post.has('contain-intrinsic-inline-size')).toBe(false)
  })

  it('stay off the list itself, which has to lay out to place its posts', () => {
    expect(rule('.posts').has('content-visibility')).toBe(false)
    expect(rule('.items').has('content-visibility')).toBe(false)
  })
})
