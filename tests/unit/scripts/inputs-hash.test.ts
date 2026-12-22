import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const script = path.resolve('.github/scripts/inputs-hash.sh')

// A git hook sets GIT_DIR and friends, which would point these commands at the real repository.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
) as NodeJS.ProcessEnv

let repo: string

function write(file: string, content: string) {
  mkdirSync(path.join(repo, path.dirname(file)), { recursive: true })
  writeFileSync(path.join(repo, file), content)
  execFileSync('git', ['add', file], { cwd: repo, env })
}

const run = (args: string[]) =>
  spawnSync('bash', [script, ...args], { cwd: repo, env, encoding: 'utf8' })

function hash(job: string) {
  const { status, stdout, stderr } = run([job])
  expect(stderr).toBe('')
  expect(status).toBe(0)
  expect(stdout).toMatch(/^[0-9a-f]{40}\n$/)
  return stdout
}

/** Which jobs' hashes change when the file's content does, or the file is new. */
function changedBy(file: string) {
  const before = { e2e: hash('e2e'), storybook: hash('storybook') }
  write(file, 'changed')
  return (['e2e', 'storybook'] as const).filter((job) => hash(job) !== before[job])
}

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'inputs-hash-'))
  execFileSync('git', ['init', '-q'], { cwd: repo, env })
  write('package.json', 'first')
})

afterEach(() => rmSync(repo, { recursive: true, force: true }))

describe('inputs-hash.sh', () => {
  it.each([
    'README.md',
    'components/design/notes.md',
    'docs/shipping.png',
    '.claude/settings.json',
    '.agents/skills/a.ts',
    '.vscode/settings.json',
    '.github/workflows/claude-code-review.yml',
    'tests/unit/a.test.ts',
    'tests/unit/helpers.ts',
    'tests/setup-env.ts',
  ])('ignores %s', (file) => {
    write(file, 'first')
    expect(changedBy(file)).toEqual([])
  })

  it.each([
    'components/design/card.tsx',
    'components/islands/post-stack.tsx',
    'app/(app)/layout.module.css',
    'package-lock.json',
    '.github/workflows/ci.yml',
    '.github/scripts/inputs-hash.sh',
    '.github/fonts.conf',
    'a-new-kind-of.file',
    'tests/a-new-folder/thing.ts',
  ])('runs both jobs for %s', (file) => {
    write(file, 'first')
    expect(changedBy(file)).toEqual(['e2e', 'storybook'])
  })

  it.each([
    'e2e/feed.spec.ts',
    'playwright.config.ts',
    'proxy.ts',
    'instrumentation.ts',
    'instrumentation-client.ts',
    'app/layout.tsx',
    'app/actions/feed.tsx',
    'app/(app)/settings/page.ts',
    // The mock Reddit serves these.
    'tests/fixtures/reddit/things/t3.json',
    'tests/helpers/views.ts',
    'tests/media/corpus/a.json',
  ])('runs only E2E for %s', (file) => {
    write(file, 'first')
    expect(changedBy(file)).toEqual(['e2e'])
  })

  it.each([
    '.storybook/preview.tsx',
    'components/design/story/page-frame.tsx',
    'components/design/card.stories.tsx',
    'components/design/foundations/color.mdx',
    // vitest.config.ts aliases `server-only` to this for every project.
    'tests/stubs/server-only.ts',
  ])('runs only Storybook for %s', (file) => {
    write(file, 'first')
    expect(changedBy(file)).toEqual(['storybook'])
  })

  it('sees a new file it knows nothing about', () => {
    expect(changedBy('unforeseen/thing')).toEqual(['e2e', 'storybook'])
  })

  it('covers the whole repository when run from a folder inside it', () => {
    write('lib/a.ts', 'first')
    const fromRoot = hash('e2e')
    const { stdout } = spawnSync('bash', [script, 'e2e'], {
      cwd: path.join(repo, 'lib'),
      env,
      encoding: 'utf8',
    })
    expect(stdout).toBe(fromRoot)
  })

  it.each([[[]], [['unit']], [['e2e', 'storybook']]])('fails on arguments %j', (args) => {
    const { status, stdout, stderr } = run(args)
    expect(status).not.toBe(0)
    expect(stdout).toBe('')
    expect(stderr).toContain('Usage')
  })

  it('fails when there is no file to hash', () => {
    execFileSync('git', ['rm', '-qf', 'package.json'], { cwd: repo, env })
    const { status, stdout, stderr } = run(['e2e'])
    expect(status).not.toBe(0)
    expect(stdout).toBe('')
    expect(stderr).toContain('no files')
  })
})
