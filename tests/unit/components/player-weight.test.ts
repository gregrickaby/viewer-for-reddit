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

/** All but the light shell: a page's scripts hold these only once a video is drawn. */
const LAZY = [
  'components/islands/hls-engine.tsx',
  'components/islands/hls-stream.ts',
  'components/islands/player-registry.ts',
  'components/design/media/video-chrome.tsx',
  'components/design/media/use-video-recovery.ts',
  'components/design/media/video-volume.ts',
  'components/design/media/video-controls.tsx',
  'components/design/media/video-controls.module.css',
  'components/design/media/video-settings.tsx',
  'components/design/media/video-settings.module.css',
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

  // Next prefetches every script of a linked route, so the player a page imports is a shell.
  it('imports only a light shell, and the rest by import()', () => {
    const shell = reached('components/islands/hls-video-player.tsx')
    expect(shell).toEqual(expect.arrayContaining(PLAYER))
    expect(shell.filter((file) => LAZY.includes(file))).toEqual([])
    const source = (file: string) => readFileSync(path.join(root, file), 'utf8')
    // The strings e2e/player-weight.spec.ts looks for in a page's scripts.
    for (const file of shell.filter((name) => /\.tsx?$/.test(name))) {
      expect(source(file)).not.toContain('[media:video_error]')
      expect(source(file)).not.toContain('This video cannot be played.')
    }
    expect(source('components/islands/hls-engine.tsx')).toContain('[media:video_error]')
    expect(source('components/design/media/video-chrome.tsx')).toContain(
      'This video cannot be played.',
    )
    expect(source('components/design/media/video-player.tsx')).toContain(
      "await import('@/components/design/media/video-chrome')",
    )
    expect(source('components/islands/hls-video-player.tsx')).toContain("import('./hls-engine')")
    expect(source('components/islands/hls-engine.tsx')).toContain("import('./hls-stream')")
  })

  // Without this, a walk that finds nothing would pass every page above.
  it('is found by the same walk from a page that draws videos', () => {
    expect(reached('app/(app)/home/page.tsx')).toEqual(expect.arrayContaining(PLAYER))
  })
})
