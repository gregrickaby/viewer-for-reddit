// @vitest-environment node
import { existsSync, globSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
/** Imports and re-exports that load something. A type import and `import()` don't. */
const IMPORT = /^(?:import|export)\s(?!type\s)(?:[^;'"]*?\sfrom\s+)?['"]([^'"]+)['"]/gm

function resolve(from: string, spec: string): string | undefined {
  const base = spec.startsWith('@/')
    ? path.join(root, spec.slice(2))
    : spec.startsWith('.')
      ? path.resolve(path.dirname(from), spec)
      : undefined
  if (!base) return undefined
  return ['', '.ts', '.tsx']
    .map((end) => base + end)
    .find((file) => existsSync(file) && statSync(file).isFile())
}

const sources = globSync('{app,components,lib}/**/*.{ts,tsx}', { cwd: root }).filter((file) =>
  statSync(path.join(root, file)).isFile(),
)
const starts = (file: string, directive: string) =>
  readFileSync(path.join(root, file), 'utf8').startsWith(`'${directive}'`)

/** The client components that reach zod. A Server Action is a reference in the browser. */
function reachesZod(entry: string): boolean {
  const queue = [path.join(root, entry)]
  const seen = new Set(queue)
  for (const file of queue) {
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      if (spec === 'zod') return true
      const next = resolve(file, spec!)
      if (!next || seen.has(next) || !/\.tsx?$/.test(next)) continue
      seen.add(next)
      if (!starts(path.relative(root, next), 'use server')) queue.push(next)
    }
  }
  return false
}

describe('zod stays out of the browser', () => {
  const clients = sources.filter((file) => starts(file, 'use client'))

  it('is reached by no client component', () => {
    expect(clients.length).toBeGreaterThan(20)
    expect(clients.filter(reachesZod)).toEqual([])
  })

  // Without this, a walk that finds nothing would pass.
  it('is found by the same walk from a server module', () => {
    expect(reachesZod('lib/env.ts')).toBe(true)
  })
})
