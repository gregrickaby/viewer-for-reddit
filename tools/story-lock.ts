/*
 * Runs a command once no other story run is going on this machine (see `tools/lib/steps.ts`).
 * Output and exit code are the command's own.
 *
 *   tsx tools/story-lock.ts vitest run --project='storybook-*'
 */
import { spawn } from 'node:child_process'

import { acquire, LOCK_HELD_ENV } from '@/tools/lib/steps'

const [command, ...args] = process.argv.slice(2)
if (!command) {
  console.log('Usage: tsx tools/story-lock.ts <command> [args]')
  process.exit(1)
}

const release = process.env[LOCK_HELD_ENV]
  ? undefined
  : await acquire(`${command} ${args[0] ?? ''}`)
const child = spawn(command, args, { stdio: 'inherit' })
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
  process.on(signal, () => child.kill(signal))
}
child.on('error', (error) => {
  release?.()
  console.log(String(error))
  process.exit(1)
})
child.on('close', (code, signal) => {
  release?.()
  process.exit(code ?? (signal ? 128 : 1))
})
