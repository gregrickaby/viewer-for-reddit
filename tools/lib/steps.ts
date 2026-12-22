/*
 * Story runs take turns on the machine: a run holds a fixed port on 127.0.0.1, and anyone
 * else waits. The system frees the port when its holder dies, so no lock can go stale.
 */
import net from 'node:net'
import { fileURLToPath } from 'node:url'

interface LockOptions {
  /** The port held while a run goes. */
  lockPort?: number
  /** How long a waiting run sleeps between tries. */
  pollMs?: number
}

const LOCK_PORT = 47613
/** Set for a child that already runs under the lock, so a nested run doesn't wait for its parent. */
export const LOCK_HELD_ENV = 'STORY_LOCK_HELD'

/** The checkout this file lives in, so scripts work from any worktree. */
export const repoRoot = fileURLToPath(new URL('../../', import.meta.url))

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Our server's reply starts with this; anything else on the port is some other program. */
const LOCK_PREFIX = 'story-lock:'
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
export async function acquire(label: string, options: LockOptions = {}): Promise<() => void> {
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
