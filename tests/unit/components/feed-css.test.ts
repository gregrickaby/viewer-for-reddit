import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const css = readFileSync(
  fileURLToPath(new URL('../../../components/feed/feed.module.css', import.meta.url)),
  'utf8',
)

/** Only WebKit supports `hanging-punctuation`, so this condition leaves Safari out. */
const NOT_WEBKIT = '@supports not (hanging-punctuation: first)'

/** The text inside the braces that open at `start`. */
function body(source: string, start: number): string {
  const open = source.indexOf('{', start)
  let depth = 0
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++
    if (source[i] === '}' && --depth === 0) return source.slice(open + 1, i)
  }
  throw new Error('Unclosed block')
}

/** The declarations of the first rule for `selector` in `source`. */
function rule(source: string, selector: string): Map<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`^\\s*${escaped}\\s*\\{`, 'm').exec(source)
  if (!match) throw new Error(`No rule for ${selector}`)
  const declarations = new Map<string, string>()
  for (const declaration of body(source, match.index).matchAll(/([a-z-]+):\s*([^;]+);/g)) {
    declarations.set(declaration[1]!, declaration[2]!.trim())
  }
  return declarations
}

function notWebKit(): string {
  const start = css.indexOf(NOT_WEBKIT)
  if (start === -1) throw new Error(`No ${NOT_WEBKIT} block`)
  return body(css, start)
}

describe('feed post items', () => {
  it('let the browser skip layout and paint for posts off screen', () => {
    expect(rule(notWebKit(), '.post').get('content-visibility')).toBe('auto')
  })

  it('remember each post height once it renders, with a placeholder until then', () => {
    expect(rule(notWebKit(), '.post').get('contain-intrinsic-block-size')).toMatch(
      /^auto \d+(\.\d+)?rem$/,
    )
  })

  it('leave the width to the list, so a skipped post never widens the page', () => {
    const post = rule(notWebKit(), '.post')
    expect(post.has('contain-intrinsic-size')).toBe(false)
    expect(post.has('contain-intrinsic-inline-size')).toBe(false)
  })

  it('stay rendered in WebKit, where skipped posts load images and players late', () => {
    const outside = css.replace(notWebKit(), '')
    expect(outside).not.toMatch(/content-visibility|contain-intrinsic/)
  })

  it('keep layout and paint inside each post in every engine, WebKit included', () => {
    expect(rule(css, '.post').get('contain')).toBe('layout paint')
  })

  it('stay off the list itself, which has to lay out to place its posts', () => {
    expect(rule(css, '.posts').has('content-visibility')).toBe(false)
    expect(rule(css, '.items').has('content-visibility')).toBe(false)
  })

  it('hold the list to its container, so a post that remembers a wider size cannot grow the column', () => {
    expect(rule(css, '.items').get('grid-template-columns')).toBe('minmax(0, 1fr)')
  })
})
