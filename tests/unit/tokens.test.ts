import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/*
 * WCAG AA contrast for every semantic color pair, in both themes
 *.
 */

const css = readFileSync(
  fileURLToPath(new URL('../../app/styles/tokens.css', import.meta.url)),
  'utf8',
)

type Theme = 'light' | 'dark'
type Layout = 'full-bleed' | 'grouped' | 'compact'
const LAYOUTS: Layout[] = ['full-bleed', 'grouped', 'compact']

/** The declarations inside the first rule whose selector is exactly `selector`. */
function block(selector: string): Map<string, string> {
  const start = css.indexOf(`${selector} {`)
  if (start === -1) return new Map()
  const open = css.indexOf('{', start)
  let depth = 0
  let end = open
  for (; end < css.length; end++) {
    if (css[end] === '{') depth++
    if (css[end] === '}' && --depth === 0) break
  }
  const declarations = new Map<string, string>()
  for (const match of css.slice(open + 1, end).matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) {
    declarations.set(match[1]!, match[2]!.trim())
  }
  return declarations
}

/** Full Bleed is the base `:root`; the other layouts override some tokens. */
const declarations: Record<Layout, Map<string, string>> = {
  'full-bleed': block(':root'),
  grouped: new Map([...block(':root'), ...block(":root[data-layout='grouped']")]),
  compact: new Map([...block(':root'), ...block(":root[data-layout='compact']")]),
}

function resolve(token: string, theme: Theme, layout: Layout = 'full-bleed'): string {
  const raw = declarations[layout].get(token)
  if (!raw) throw new Error(`Unknown token ${token}`)
  return resolveValue(raw, theme, layout)
}

function resolveValue(value: string, theme: Theme, layout: Layout): string {
  const lightDark = /^light-dark\((.+)\)$/.exec(value)
  if (lightDark) {
    const [light, dark] = splitArgs(lightDark[1]!)
    return resolveValue(theme === 'light' ? light! : dark!, theme, layout)
  }
  const variable = /^var\((--[a-z0-9-]+)\)$/.exec(value)
  if (variable) return resolve(variable[1]!, theme, layout)
  return value
}

/** `foreground` at `alpha` over `background`, as `#rrggbb`: a translucent pill on a card. */
function composite(foreground: string, background: string, alpha: number): string {
  const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(expand(hex).slice(i, i + 2), 16))
  const [f, b] = [channels(foreground), channels(background)]
  return `#${f
    .map((c, i) => Math.round(c * alpha + b[i]! * (1 - alpha)))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`
}

function expand(hex: string): string {
  return hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex
}

function splitArgs(args: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const char of args) {
    if (char === '(') depth++
    if (char === ')') depth--
    if (char === ',' && depth === 0) {
      parts.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  parts.push(current.trim())
  return parts
}

function luminance(hex: string): number {
  const full = expand(hex)
  const channels = [1, 3, 5].map((i) => parseInt(full.slice(i, i + 2), 16) / 255)
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

const TEXT = 4.5
const UI = 3

const pairs: Array<[foreground: string, background: string, minimum: number]> = [
  ['--text-1', '--surface-page', TEXT],
  ['--text-1', '--surface-card', TEXT],
  ['--text-2', '--surface-card', TEXT],
  ['--text-3', '--surface-card', TEXT],
  ['--text-3', '--surface-page', TEXT],
  ['--accent', '--surface-card', TEXT],
  ['--accent', '--surface-page', TEXT],
  ['--accent-contrast', '--accent-fill', TEXT],
  ['--accent-contrast', '--accent-fill-hover', TEXT],
  ['--upvote', '--surface-card', TEXT],
  ['--downvote', '--surface-card', TEXT],
  ['--danger', '--surface-card', TEXT],
  ['--success', '--surface-card', UI],
  ['--nsfw', '--surface-card', TEXT],
  ['--accent-contrast', '--badge-nsfw', TEXT],
  ['--accent-contrast', '--badge-spoiler', TEXT],
  ['--text-1', '--surface-hover', TEXT],
  ['--text-2', '--surface-hover', TEXT],
  ['--text-2', '--surface-sunken', TEXT],
  ['--focus-ring', '--surface-page', UI],
  ['--border-strong', '--surface-card', UI],
]

const layoutThemes = LAYOUTS.flatMap((layout) =>
  (['light', 'dark'] as const).map((theme) => [layout, theme] as const),
)

describe.each(layoutThemes)('%s layout, %s theme contrast', (layout, theme) => {
  it.each(pairs)('%s on %s ≥ %d:1', (foreground, background, minimum) => {
    const ratio = contrast(resolve(foreground, theme, layout), resolve(background, theme, layout))
    expect(ratio, `${foreground} on ${background} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(
      minimum,
    )
  })

  // The header is translucent (`--bar-alpha`); check it as drawn over the page.
  it('header text on the header ≥ 4.5:1', () => {
    const alpha = Number.parseFloat(resolve('--bar-alpha', theme, layout)) / 100
    const header = composite(
      resolve('--chrome', theme, layout),
      resolve('--surface-page', theme, layout),
      alpha,
    )
    const ratio = contrast(resolve('--chrome-ink', theme, layout), header)
    expect(ratio, `--chrome-ink on ${header} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXT)
  })

  // Pills tint the card with up to 8% of the text color.
  it('an upvoted score on a pill ≥ 4.5:1', () => {
    const card = resolve('--surface-card', theme, layout)
    const pill = composite(resolve('--text-1', theme, layout), card, 0.08)
    const ratio = contrast(resolve('--upvote-ink', theme, layout), pill)
    expect(ratio, `--upvote-ink on ${pill} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(TEXT)
  })
})

describe('layout overrides', () => {
  it('only override tokens the base defines', () => {
    for (const layout of ['grouped', 'compact'] as const) {
      for (const token of block(`:root[data-layout='${layout}']`).keys()) {
        expect(declarations['full-bleed'].has(token), `${layout} ${token}`).toBe(true)
      }
    }
  })
})
