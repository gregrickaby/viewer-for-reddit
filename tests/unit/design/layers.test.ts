import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(`app/styles/${file}`, 'utf8')

const STATEMENT = '@layer reset, tokens, design-tokens, base, components, utilities;'

describe('cascade layers', () => {
  // Whichever of these a chunk puts first decides the order, so each says all of it.
  it.each(readdirSync('app/styles').filter((file) => file.endsWith('.css')))(
    '%s states the whole order before its first rules',
    (file) => {
      const css = read(file)
      expect(css).toContain(STATEMENT)
      expect(css.indexOf(STATEMENT)).toBeLessThanOrEqual(css.search(/@layer [\w-]+ \{|$/))
    },
  )

  it("keeps the design's values in a layer of their own, above the base tokens", () => {
    expect(read('design-tokens.css')).toContain('@layer design-tokens {')
    expect(read('design-tokens.css')).not.toContain('@layer tokens {')
  })
})
