/*
 * Runs the steps of a verify script one after another and stops at the first failure.
 * Prints one short line per finished step, then `ok`, or the failed step's name and the
 * last 40 lines of its output.
 *
 * Story runs take turns on the machine: a step with `lock` holds a fixed port on 127.0.0.1
 * while it runs, and anyone else waits. The system frees the port when its holder dies, so
 * no lock can go stale.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import net from 'node:net'
import { fileURLToPath } from 'node:url'

import { tailLines } from '@/tools/lib/cli'

export interface Step {
  name: string
  command: string
  args: string[]
  env?: NodeJS.ProcessEnv
  /** Story runs take turns on the machine, so a busy Mac doesn't time them out. */
  lock?: boolean
}

export interface RunOptions {
  /** The port held while a locked step runs. */
  lockPort?: number
  /** How long a waiting run sleeps between tries. */
  pollMs?: number
}

export const LOCK_PORT = 47613
/** Set for a child that already runs under the lock, so a nested run doesn't wait for its parent. */
export const LOCK_HELD_ENV = 'STORY_LOCK_HELD'
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const
const KILL_AFTER_MS = 5000

/** The checkout this file lives in, so scripts work from any worktree. */
export const repoRoot = fileURLToPath(new URL('../../', import.meta.url))

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Our server's reply starts with this; anything else on the port is some other program. */
export const LOCK_PREFIX = 'story-lock:'
const FOREIGN_LIMIT = 5
const ASK_MS = 1000

/** Asks whoever holds the port for its label: undefined when the reply isn't ours or doesn't come. */
function holderLabel(port: number): Promise<string | undefined> {
  return new Promise((resolve) => {
    let text = ''
    const socket = net.connect(port, '127.0.0.1')
    // A hard deadline: a chatty or silent program can't keep the socket open.
    const deadline = setTimeout(() => socket.destroy(), ASK_MS)
    socket.on('data', (chunk) => (text += chunk.toString()))
    socket.on('error', () => undefined)
    socket.on('close', () => {
      clearTimeout(deadline)
      resolve(text.startsWith(LOCK_PREFIX) ? text.slice(LOCK_PREFIX.length) : undefined)
    })
  })
}

function listen(port: number, label: string): Promise<net.Server | undefined> {
  return new Promise((resolve, reject) => {
    const server = net.createServer((socket) => {
      // A reset connection must not crash the holder.
      socket.on('error', () => undefined)
      socket.end(`${LOCK_PREFIX}${label}`)
    })
    server.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'EADDRINUSE') resolve(undefined)
      else reject(error)
    })
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => resolve(server))
  })
}

/** Waits for the lock; returns the function that frees it. Throws if another program holds the port. */
export async function acquire(label: string, options: RunOptions = {}): Promise<() => void> {
  const { lockPort = LOCK_PORT, pollMs = 2000 } = options
  let announced = ''
  let foreign = 0
  for (;;) {
    const server = await listen(lockPort, label)
    if (server) return () => void server.close()
    const holder = await holderLabel(lockPort)
    if (holder === undefined) {
      if (++foreign >= FOREIGN_LIMIT) {
        throw new Error(
          `Port ${lockPort} on 127.0.0.1 is held by a program that is not a story run. Stop it, or free the port.`,
        )
      }
    } else {
      foreign = 0
      if (holder !== announced) {
        announced = holder
        console.log(`Waiting for the story run "${holder}"`)
      }
    }
    await sleep(pollMs)
  }
}

/** Stops a child's whole process group: SIGTERM, then SIGKILL after 5 seconds. */
async function stopGroup(child: ChildProcess, closed: Promise<unknown>) {
  const pid = child.pid as number
  const signal = (name: NodeJS.Signals) => {
    try {
      process.kill(-pid, name)
    } catch {
      // The group is already gone.
    }
  }
  signal('SIGTERM')
  await Promise.race([closed, sleep(KILL_AFTER_MS)])
  signal('SIGKILL')
}

interface Running {
  child: ChildProcess
  closed: Promise<unknown>
}

function run(step: Step, env: Record<string, string>, current: { running?: Running }) {
  const child = spawn(step.command, step.args, {
    cwd: repoRoot,
    env: {
      ...process.env,
      FORCE_COLOR: undefined,
      STORYBOOK_DISABLE_TELEMETRY: '1',
      NO_COLOR: '1',
      ...env,
      ...step.env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    // Its own process group, so a signal reaches the browsers and workers it started.
    detached: true,
  })
  let output = ''
  const keep = (chunk: Buffer) => {
    output = (output + chunk.toString()).slice(-20000)
  }
  child.stdout.on('data', keep)
  child.stderr.on('data', keep)
  const result = new Promise<{ code: number; output: string }>((resolve) => {
    child.on('error', (error) => resolve({ code: 1, output: output + String(error) }))
    child.on('close', (code) => resolve({ code: code ?? 1, output }))
  })
  current.running = { child, closed: result }
  return result
}

/** Returns the exit code for the process. */
export async function runSteps(steps: Step[], options: RunOptions = {}): Promise<number> {
  const current: { running?: Running } = {}
  let release: (() => void) | undefined
  let stopping = false
  const stop = async () => {
    stopping = true
    if (current.running) await stopGroup(current.running.child, current.running.closed)
    release?.()
    process.exit(130)
  }
  for (const signal of SIGNALS) process.on(signal, stop)
  try {
    for (const step of steps) {
      const started = Date.now()
      if (step.lock && !release && !process.env[LOCK_HELD_ENV]) {
        try {
          release = await acquire(`${step.name}, ${repoRoot}`, options)
        } catch (error) {
          console.log((error as Error).message)
          return 1
        }
      }
      const { code, output } = await run(step, release ? { [LOCK_HELD_ENV]: '1' } : {}, current)
      // A signal stopped the step; `stop` exits once the group is gone.
      if (stopping) await new Promise(() => undefined)
      if (code !== 0) {
        console.log(`FAILED: ${step.name}\n${tailLines(output)}`)
        return 1
      }
      console.log(`  ${step.name} (${Math.round((Date.now() - started) / 1000)}s)`)
    }
    console.log('ok')
    return 0
  } finally {
    release?.()
    for (const signal of SIGNALS) process.off(signal, stop)
  }
}
