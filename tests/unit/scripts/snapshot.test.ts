import { execFileSync } from 'node:child_process'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import { cleanGitEnv, createSnapshot, disposeSnapshot, type Snapshot } from '@/tools/lib/snapshot'

const roots: string[] = []
const snapshots: Snapshot[] = []

function git(cwd: string, ...args: string[]) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', env: cleanGitEnv() })
}

function initRepo(commit = true) {
  const root = mkdtempSync(path.join(tmpdir(), 'snapshot-test-'))
  roots.push(root)
  git(root, 'init', '-q')
  git(root, 'config', 'user.email', 'a@b.c')
  git(root, 'config', 'user.name', 'test')
  git(root, 'config', 'commit.gpgsign', 'false')
  writeFileSync(path.join(root, '.gitignore'), 'node_modules\n*.d.ts\n')
  writeFileSync(path.join(root, 'a.txt'), 'one\n')
  writeFileSync(path.join(root, 'gone.txt'), 'x\n')
  if (commit) {
    git(root, 'add', '.')
    git(root, 'commit', '-qm', 'start')
  }
  mkdirSync(path.join(root, 'node_modules'))
  writeFileSync(path.join(root, 'node_modules', 'keep.txt'), 'keep')
  writeFileSync(path.join(root, 'ignored.d.ts'), 'ignored')
  return root
}

function snap(root: string) {
  const snapshot = createSnapshot(root)
  snapshots.push(snapshot)
  return snapshot
}

function tempDirs() {
  return readdirSync(tmpdir()).filter((name) => name.startsWith('typecheck-clean-'))
}

afterEach(() => {
  for (const snapshot of snapshots.splice(0)) disposeSnapshot(snapshot)
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('snapshot', () => {
  it('carries uncommitted and untracked changes but not ignored files', () => {
    const root = initRepo()
    writeFileSync(path.join(root, 'a.txt'), 'two\n')
    rmSync(path.join(root, 'gone.txt'))
    mkdirSync(path.join(root, 'sub'))
    writeFileSync(path.join(root, 'sub', 'new.txt'), 'new')

    const { dir } = snap(root)
    expect(readFileSync(path.join(dir, 'a.txt'), 'utf8')).toBe('two\n')
    expect(existsSync(path.join(dir, 'gone.txt'))).toBe(false)
    expect(readFileSync(path.join(dir, 'sub', 'new.txt'), 'utf8')).toBe('new')
    expect(existsSync(path.join(dir, 'ignored.d.ts'))).toBe(false)
    expect(readFileSync(path.join(dir, 'node_modules', 'keep.txt'), 'utf8')).toBe('keep')
  })

  it('copies staged changes, including a staged new file', () => {
    const root = initRepo()
    writeFileSync(path.join(root, 'a.txt'), 'staged\n')
    writeFileSync(path.join(root, 'added.txt'), 'added')
    git(root, 'add', 'a.txt', 'added.txt')

    const { dir } = snap(root)
    expect(readFileSync(path.join(dir, 'a.txt'), 'utf8')).toBe('staged\n')
    expect(readFileSync(path.join(dir, 'added.txt'), 'utf8')).toBe('added')
  })

  it('removes the worktree and leaves the real node_modules alone', () => {
    const root = initRepo()
    const snapshot = createSnapshot(root)
    disposeSnapshot(snapshot)

    expect(existsSync(snapshot.dir)).toBe(false)
    expect(git(root, 'worktree', 'list').trim().split('\n')).toHaveLength(1)
    expect(readFileSync(path.join(root, 'node_modules', 'keep.txt'), 'utf8')).toBe('keep')
  })

  it("keeps another worktree's stale registration", () => {
    const root = initRepo()
    const other = path.join(mkdtempSync(path.join(tmpdir(), 'snapshot-other-')), 'tree')
    roots.push(path.dirname(other))
    git(root, 'worktree', 'add', '--detach', other, 'HEAD')
    rmSync(other, { recursive: true, force: true })

    disposeSnapshot(createSnapshot(root))
    expect(git(root, 'worktree', 'list')).toContain(other)
  })

  it('leaves no worktree or temp folder when the worktree cannot be made', () => {
    const root = initRepo(false)
    const before = tempDirs()

    expect(() => createSnapshot(root)).toThrow()
    expect(tempDirs()).toEqual(before)
  })

  it('leaves no worktree or temp folder when copying fails', () => {
    const root = initRepo()
    const secret = path.join(root, 'secret.txt')
    writeFileSync(secret, 'x')
    chmodSync(secret, 0o000)
    const before = tempDirs()

    try {
      expect(() => createSnapshot(root)).toThrow()
    } finally {
      chmodSync(secret, 0o600)
    }
    expect(tempDirs()).toEqual(before)
    expect(git(root, 'worktree', 'list').trim().split('\n')).toHaveLength(1)
  })

  it('ignores GIT_DIR in the environment', () => {
    const root = initRepo()
    const decoy = initRepo()
    process.env.GIT_DIR = path.join(decoy, '.git')
    try {
      snap(root)
      expect(git(root, 'worktree', 'list').trim().split('\n')).toHaveLength(2)
    } finally {
      delete process.env.GIT_DIR
    }
    expect(git(decoy, 'worktree', 'list').trim().split('\n')).toHaveLength(1)
  })
})
