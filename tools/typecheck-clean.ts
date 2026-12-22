/*
 * Typechecks the checkout the way a clean clone sees it: no generated `*.module.css.d.ts`
 * files, so Next types a CSS module as a string index. `npm run check` generates them first
 * and can't see errors that only show up without them, such as `string | undefined` in
 * `next build`.
 *
 *   npm run typecheck:clean
 *
 * Checks a temporary worktree of HEAD plus the uncommitted changes. Prints `ok`, or the
 * errors, and always removes the worktree, also on Ctrl-C or SIGTERM.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import path from 'node:path'

import { createSnapshot, disposeSnapshot, type Snapshot } from '@/tools/lib/snapshot'
import { repoRoot } from '@/tools/lib/steps'

let snapshot: Snapshot | undefined
let child: ChildProcess | undefined
let cleaned = false

function cleanup() {
  if (cleaned || !snapshot) return
  cleaned = true
  disposeSnapshot(snapshot)
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(signal, () => {
    child?.kill('SIGTERM')
    cleanup()
    process.exit(130)
  })
}

function run(command: string, args: string[], cwd: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const output: Buffer[] = []
    child = spawn(path.join(repoRoot, 'node_modules', '.bin', command), args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout?.on('data', (chunk: Buffer) => output.push(chunk))
    child.stderr?.on('data', (chunk: Buffer) => output.push(chunk))
    child.on('error', (error) => resolve(`${command}: ${error.message}\n`))
    child.on('close', (status) =>
      resolve(status === 0 ? undefined : Buffer.concat(output).toString() || `${command} failed\n`),
    )
  })
}

let code = 0
try {
  snapshot = createSnapshot(repoRoot)
  for (const [command, ...args] of [
    ['next', 'typegen'],
    ['tsc', '--noEmit'],
  ] as const) {
    const failure = await run(command, args, snapshot.dir)
    if (failure !== undefined) {
      process.stdout.write(failure)
      code = 1
      break
    }
  }
  if (code === 0) console.log('ok')
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  code = 1
} finally {
  cleanup()
}
process.exit(code)
