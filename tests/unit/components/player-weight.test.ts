// @vitest-environment node
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()
/** Static imports and re-exports. A type import and `import()` pull nothing in. */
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

/** Every file a page's static imports reach. */
function reached(entry: string): string[] {
  const seen = new Set<string>()
  const queue = [path.join(root, entry)]
  for (const file of queue) {
    if (seen.has(file)) continue
    seen.add(file)
    if (!/\.tsx?$/.test(file)) continue
    for (const [, spec] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const next = resolve(file, spec!)
      if (next) queue.push(next)
    }
  }
  return [...seen].map((file) => path.relative(root, file))
}

const PLAYER = [
  'components/islands/hls-video-player.tsx',
  'components/design/media/video-player.tsx',
  'components/design/media/video-player.module.css',
]

describe('the video player is not part of a page that has no video', () => {
  it.each([
    'app/(app)/layout.tsx',
    'app/(app)/multis/page.tsx',
    'app/(app)/multis/[multi]/page.tsx',
    'app/(app)/subreddits/page.tsx',
    'app/(app)/settings/page.tsx',
    'app/(app)/live/[id]/page.tsx',
  ])('%s', (entry) => {
    expect(reached(entry).filter((file) => PLAYER.includes(file))).toEqual([])
  })

  // Without this, a walk that finds nothing would pass every page above.
  it('is found by the same walk from a page that draws videos', () => {
    expect(reached('app/(app)/home/page.tsx')).toEqual(expect.arrayContaining(PLAYER))
  })
})
