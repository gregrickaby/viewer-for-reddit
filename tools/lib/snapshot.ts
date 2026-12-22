/*
 * A temporary detached worktree of HEAD with the checkout's uncommitted changes applied,
 * including staged changes and new untracked files, so a check runs on the code being worked
 * on without the generated files that are gitignored (`*.module.css.d.ts`, `.next/`).
 *
 * `node_modules` is a symlink to the checkout's. `disposeSnapshot` unlinks it before the
 * worktree is removed, so the real folder is never touched.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

export interface Snapshot {
  /** The checkout the snapshot was taken from. */
  source: string
  /** The temporary worktree. */
  dir: string
}

/** The environment without `GIT_*` keys, so a hook's `GIT_DIR` can't point git at another repo. */
export function cleanGitEnv(): NodeJS.ProcessEnv {
  const entries = Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))
  return Object.fromEntries(entries) as NodeJS.ProcessEnv
}

function git(cwd: string, args: string[], input?: Buffer) {
  return execFileSync('git', args, {
    cwd,
    env: cleanGitEnv(),
    input,
    maxBuffer: 1 << 28,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
}

/** A temporary worktree holding HEAD plus the changes in `source`. */
export function createSnapshot(source: string): Snapshot {
  const parent = mkdtempSync(path.join(tmpdir(), 'typecheck-clean-'))
  const dir = path.join(parent, 'tree')
  try {
    git(source, ['worktree', 'add', '--detach', dir, 'HEAD'])
  } catch (error) {
    rmSync(parent, { recursive: true, force: true })
    throw error
  }
  const snapshot = { source, dir }
  try {
    // Fixed prefixes and no external diff or text conversion keep personal git config from
    // changing the patch.
    const diff = git(source, [
      'diff',
      'HEAD',
      '--binary',
      '--no-ext-diff',
      '--no-textconv',
      '--src-prefix=a/',
      '--dst-prefix=b/',
    ])
    if (diff.length > 0) git(dir, ['apply', '--whitespace=nowarn'], diff)

    const untracked = git(source, ['ls-files', '--others', '--exclude-standard', '-z'])
      .toString()
      .split('\0')
      .filter(Boolean)
    for (const file of untracked) {
      mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
      cpSync(path.join(source, file), path.join(dir, file), {
        recursive: true,
        verbatimSymlinks: true,
      })
    }
    symlinkSync(path.join(source, 'node_modules'), path.join(dir, 'node_modules'))
  } catch (error) {
    disposeSnapshot(snapshot)
    throw error
  }
  return snapshot
}

/**
 * Unlinks the `node_modules` symlink, then removes this worktree and its folder. Other
 * worktree registrations are left alone, and a failure here never throws.
 */
export function disposeSnapshot({ source, dir }: Snapshot) {
  try {
    rmSync(path.join(dir, 'node_modules'), { force: true })
    git(source, ['worktree', 'remove', '--force', dir])
  } catch {
    // The folder still goes below.
  }
  try {
    rmSync(path.dirname(dir), { recursive: true, force: true })
  } catch {
    // Nothing more to do; the original error matters more.
  }
}
