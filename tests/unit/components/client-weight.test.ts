// @vitest-environment node
import { existsSync, globSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
/** Imports and re-exports that load something. A type import and `import()` don't. */
const IMPORT = /^(?:import|export)\s(?!type\s)(?:([^;'"]*?)\sfrom\s+)?['"]([^'"]+)['"]/gm

/** Whether every name between the braces is marked `type`, so nothing loads. */
function onlyTypes(clause = ''): boolean {
  if (!clause.startsWith('{')) return false
  const names = clause.slice(1, -1).split(',')
  return names.every((name) => !name.trim() || name.trim().startsWith('type '))
}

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

/**
 * The imports that lead from a client component to one of `targets`, or undefined when none do.
 * A Server Action is a reference in the browser, so the walk stops at it.
 */
function chainTo(entry: string, targets: readonly string[]): string | undefined {
  const queue = [{ file: path.join(root, entry), chain: entry }]
  const seen = new Set([queue[0]!.file])
  for (const { file, chain } of queue) {
    for (const [, clause, spec] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      if (onlyTypes(clause)) continue
      if (targets.includes(spec!)) return `${chain} -> ${spec}`
      const next = resolve(file, spec!)
      if (!next || seen.has(next) || !/\.tsx?$/.test(next)) continue
      seen.add(next)
      const name = path.relative(root, next)
      if (!starts(name, 'use server')) queue.push({ file: next, chain: `${chain} -> ${name}` })
    }
  }
  return undefined
}

const clients = sources.filter((file) => starts(file, 'use client'))
const chains = (targets: readonly string[]) =>
  clients.map((file) => chainTo(file, targets)).filter((chain) => chain !== undefined)

describe('zod stays out of the browser', () => {
  it('is reached by no client component', () => {
    expect(clients.length).toBeGreaterThan(20)
    expect(chains(['zod'])).toEqual([])
  })

  // Without this, a walk that finds nothing would pass.
  it('is found by the same walk from a server module', () => {
    expect(chainTo('lib/env.ts', ['zod'])).toBeDefined()
  })
})

// The production build fails on these, and only the build would say so.
describe('server modules stay out of the browser', () => {
  const server = ['server-only', 'next/headers']

  it('are reached by no client component', () => {
    expect(chains(server)).toEqual([])
  })

  it('are found by the same walk from a server module', () => {
    expect(chainTo('components/shell/app-header.tsx', server)).toBeDefined()
  })
})
