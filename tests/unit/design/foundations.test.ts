import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * The Foundations pages write their token values into the MDX so the docs manifest can read
 * them. These tests keep those values in step with the CSS.
 */

function declarations(file: string, source = readFileSync(file, 'utf8')): Map<string, string> {
  const map = new Map<string, string>()
  for (const match of source.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) {
    map.set(match[1]!, match[2]!.trim().replace(/\s+/g, ' '))
  }
  return map
}

const redesignCss = readFileSync('app/styles/redesign-tokens.css', 'utf8')
// Declarations after the first media query apply only at that width.
const [redesignBase = '', ...redesignMedia] = redesignCss.split('@media')
const redesign = declarations('', redesignBase)
const wide = declarations('', redesignMedia.join('@media'))
const base = declarations('app/styles/tokens.css')
const page = (name: string) => readFileSync(`components/design/foundations/${name}.mdx`, 'utf8')

function tidy(value: string) {
  return value.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim()
}

function colorPair(value: string): [string, string] {
  const match = /^light-dark\(([^,]+),\s*([^)]+)\)$/.exec(value)
  if (match) return [tidy(match[1]!), tidy(match[2]!)]
  const stops = [...value.matchAll(/light-dark\(([^,]+),\s*([^)]+)\)/g)]
  if (!stops.length) return [tidy(value), tidy(value)]
  let light = value
  let dark = value
  for (const stop of stops) {
    light = light.replace(stop[0], stop[1]!.trim())
    dark = dark.replace(stop[0], stop[2]!.trim())
  }
  return [tidy(light), tidy(dark)]
}

describe('foundations colors page', () => {
  const swatches = [
    ...page('colors').matchAll(
      /<Swatch\s+name="(--[a-z0-9-]+)"\s+light="([^"]+)"\s+dark="([^"]+)"\s*\/>/g,
    ),
  ]
  const colorTokens = [...redesign.keys()].filter(
    (name) => !name.startsWith('--type-') && !name.startsWith('--font-'),
  )

  it('lists every color token from the redesign file once', () => {
    expect(swatches.map((s) => s[1]).sort()).toEqual([...colorTokens].sort())
  })

  it.each(swatches.map((s) => [s[1]!, s[2]!, s[3]!] as const))(
    'writes the light and dark values of %s as the CSS has them',
    (name, light, dark) => {
      expect(colorPair(redesign.get(name)!)).toEqual([tidy(light), tidy(dark)])
    },
  )
})

describe('redesign font', () => {
  it('uses the device font stack reddit.com uses', () => {
    expect(redesign.get('--font-ui')?.toLowerCase()).toBe(
      "-apple-system, system-ui, 'segoe ui', roboto, 'helvetica neue', arial, 'apple color emoji', 'segoe ui emoji', 'segoe ui symbol', sans-serif",
    )
  })

  it('puts system-ui ahead of Segoe UI, so a Mac does not fall through to Segoe UI', () => {
    const stack = redesign.get('--font-ui')?.toLowerCase() ?? ''
    expect(stack).toContain('system-ui')
    expect(stack.indexOf('system-ui')).toBeLessThan(stack.indexOf("'segoe ui'"))
  })

  it('is the only family the type tokens use', () => {
    for (const [name, value] of redesign) {
      if (name.startsWith('--type-')) expect(value).toMatch(/ var\(--font-ui\)$/)
    }
  })
})

describe('foundations type page', () => {
  const rows = [
    ...page('type').matchAll(
      /token: '(--type-[a-z-]+)',\s+use: '[^']+',\s+weight: (\d+),\s+size: (\d+),\s+line: (\d+)(?:,\s+wideSize: (\d+),\s+wideLine: (\d+))?/g,
    ),
  ]

  it('lists all fourteen text styles', () => {
    expect(rows).toHaveLength(14)
    expect(rows.map((r) => r[1]).sort()).toEqual(
      [...redesign.keys()].filter((name) => name.startsWith('--type-')).sort(),
    )
  })

  it.each(rows.map((r) => [r[1]!, r[2]!, r[3]!, r[4]!] as const))(
    'writes the weight, size and line of %s as the CSS has them',
    (name, weight, size, line) => {
      expect(redesign.get(name)).toBe(`${weight} ${size}px/${line}px var(--font-ui)`)
    },
  )

  it('shows the wide size for exactly the styles the 768px media query changes', () => {
    const shown = rows.filter((r) => r[5]).map((r) => r[1])
    expect(shown).toEqual([...wide.keys()])
    for (const r of rows.filter((row) => row[5])) {
      expect(wide.get(r[1]!)).toBe(`${r[2]} ${r[5]}px/${r[6]}px var(--font-ui)`)
    }
  })

  it('applies the wide post title from 768px up', () => {
    expect(redesignMedia.join('')).toMatch(/\(width >= 768px\)/)
  })
})

function pixels(value: string): number {
  const rem = /^([\d.]+)rem$/.exec(value)
  return rem ? parseFloat(rem[1]!) * 16 : parseFloat(value)
}

// The design uses the first six space tokens; tokens.css also has 48 and 64 for layout.
describe.each([
  ['spacing', ['--space-1', '--space-2', '--space-3', '--space-4', '--space-5', '--space-6']],
  ['corners', ['--radius-1', '--radius-2', '--radius-3', '--radius-pill']],
])('foundations %s page', (file, tokens) => {
  const rows = [...page(file).matchAll(/token: '(--[a-z0-9-]+)', px: (\d+)/g)]

  it('lists the tokens the design uses', () => {
    expect(rows.map((r) => r[1])).toEqual(tokens)
  })

  it.each(rows.map((r) => [r[1]!, Number(r[2])] as const))('writes the size of %s', (name, px) => {
    expect(pixels(base.get(name)!)).toBe(px)
  })
})
