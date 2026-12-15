import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))

/** Every CSS module under app/ and components/. */
function modules(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.module.css'))
    .map((file) => path.join(dir, file))
}

/** The class whose rule holds the declaration at `index`: the nearest `.name {` opening before it. */
function classAt(css: string, index: number): string | null {
  const before = css.slice(0, index)
  const opens = [...before.matchAll(/^\s*\.([A-Za-z][\w]*)[^{;]*\{/gm)]
  return opens.at(-1)?.[1] ?? null
}

/** Classes listed in the module's `@supports (corner-shape: squircle)` blocks. */
function squircled(css: string): Set<string> {
  const names = new Set<string>()
  for (const match of css.matchAll(
    /@supports \(corner-shape: squircle\)\s*\{([^]*?corner-shape: squircle)/g,
  )) {
    for (const name of match[1]!.matchAll(/\.([A-Za-z][\w]*)/g)) names.add(name[1]!)
  }
  for (const match of css.matchAll(
    /^\s*\.([A-Za-z][\w]*)[^{;]*\{(?:(?!^\s*\.)[^])*?@supports \(corner-shape: squircle\)/gm,
  )) {
    names.add(match[1]!)
  }
  return names
}

/*
 * Cards, media, thumbnails, and segmented controls. Pills are left out: most
 * `--radius-pill` users are circles (icon buttons, dots), which stay round; the
 * post's action pills set the squircle in post-card.module.css.
 */
describe('corner-shape', () => {
  it.each(['card', 'media', 'thumb', 'segment'])(
    'every class rounded with --radius-%s gets the squircle',
    (token) => {
      const missing: string[] = []
      for (const file of [...modules('app'), ...modules('components')]) {
        const css = readFileSync(path.join(ROOT, file), 'utf8')
        const have = squircled(css)
        for (const match of css.matchAll(
          new RegExp(`border-radius: var\\(--radius-${token}\\)`, 'g'),
        )) {
          const name = classAt(css, match.index)
          if (name && !have.has(name)) missing.push(`${file} .${name}`)
        }
      }
      expect(missing).toEqual([])
    },
  )
})
