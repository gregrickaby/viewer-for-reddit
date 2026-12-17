import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { acquire, runSteps, type Step } from '@/tools/lib/steps'

const node = (name: string, script: string, extra: Partial<Step> = {}): Step => ({
  name,
  command: process.execPath,
  args: ['-e', script],
  ...extra,
})

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as net.AddressInfo
      server.close(() => resolve(port))
    })
  })
}

afterEach(() => vi.restoreAllMocks())

describe('a foreign program on the lock port', () => {
  async function foreign(chatty: boolean) {
    const sockets: net.Socket[] = []
    const server = net.createServer((socket) => {
      sockets.push(socket)
      socket.on('error', () => undefined)
      if (chatty) socket.write('hello there')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const close = () => {
      for (const socket of sockets) socket.destroy()
      server.close()
    }
    return { port: (server.address() as net.AddressInfo).port, close }
  }

  it.each([false, true])(
    'is given up on after a few tries (chatty: %s)',
    async (chatty) => {
      const { port, close } = await foreign(chatty)
      try {
        await expect(acquire('x', { lockPort: port, pollMs: 10 })).rejects.toThrow(
          new RegExp(`Port ${port} .* not a story run`),
        )
      } finally {
        close()
      }
    },
    20000,
  )

  it('makes runSteps fail with the message', async () => {
    const { port, close } = await foreign(true)
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    try {
      expect(await runSteps([node('s', '0', { lock: true })], { lockPort: port, pollMs: 10 })).toBe(
        1,
      )
      expect(String(log.mock.calls[0]?.[0])).toMatch(/not a story run/)
    } finally {
      close()
    }
  }, 20000)
})

describe('the lock holder', () => {
  it('survives a client that resets its connection', async () => {
    const lockPort = await freePort()
    const release = await acquire('holder', { lockPort })
    await new Promise<void>((resolve) => {
      const socket = net.connect(lockPort, '127.0.0.1', () => socket.resetAndDestroy())
      socket.on('error', () => undefined)
      socket.on('close', () => resolve())
    })
    await new Promise((resolve) => setTimeout(resolve, 50))
    const waiting = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const second = acquire('second', { lockPort, pollMs: 20 })
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(waiting).toHaveBeenCalledWith('Waiting for the story run "holder"')
    release()
    ;(await second)()
  })
})

describe('runSteps', () => {
  it('prints each step and ok', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    expect(await runSteps([node('one', '0')])).toBe(0)
    const lines = log.mock.calls.map((call) => String(call[0]))
    expect(lines[0]).toMatch(/one \(\d+s\)/)
    expect(lines[1]).toBe('ok')
  })

  it('stops at the first failure with its name and output', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const code = await runSteps([
      node('bad', 'console.log("boom"); console.error("trace"); process.exit(3)'),
      node('never', 'console.log("ran")'),
    ])
    expect(code).toBe(1)
    const text = log.mock.calls.map((call) => String(call[0])).join('\n')
    expect(text).toMatch(/FAILED: bad\nboom\ntrace/)
    expect(text).not.toMatch(/never|ran/)
  })

  it('fails a command that cannot start', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    expect(await runSteps([{ name: 'missing', command: 'no-such-command-here', args: [] }])).toBe(1)
    expect(String(log.mock.calls[0]?.[0])).toMatch(/FAILED: missing/)
  })

  it('lets locked runs take turns, and says who it waits for', async () => {
    const lockPort = await freePort()
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const events: string[] = []
    const script = (label: string) => node(label, 'setTimeout(() => {}, 300)', { lock: true })
    const first = runSteps([script('first')], { lockPort, pollMs: 50 }).then(() =>
      events.push('first done'),
    )
    await new Promise((resolve) => setTimeout(resolve, 100))
    const second = runSteps([script('second')], { lockPort, pollMs: 50 }).then(() =>
      events.push('second done'),
    )
    await Promise.all([first, second])
    expect(events).toEqual(['first done', 'second done'])
    const waiting = log.mock.calls
      .map((call) => String(call[0]))
      .filter((line) => line.startsWith('Waiting'))
    expect(waiting).toHaveLength(1)
    expect(waiting[0]).toMatch(/Waiting for the story run "first,/)
  })

  it('takes the lock again once its holder is released', async () => {
    const lockPort = await freePort()
    const release = await acquire('one', { lockPort })
    release()
    const again = await acquire('two', { lockPort, pollMs: 20 })
    again()
  })

  it('stops the whole process group on SIGTERM', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'steps-'))
    const pidFile = path.join(dir, 'pid')
    const fixture = path.resolve('tests/helpers/run-steps-fixture.ts')
    const child = spawn(process.execPath, ['--import', 'tsx', fixture, pidFile], {
      stdio: 'ignore',
    })
    const closed = new Promise<number | null>((resolve) => child.on('close', resolve))
    for (
      let i = 0;
      i < 100 && !(existsSync(pidFile) && readFileSync(pidFile, 'utf8').trim());
      i++
    ) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    const grandchild = Number(readFileSync(pidFile, 'utf8'))
    expect(() => process.kill(grandchild, 0)).not.toThrow()
    child.kill('SIGTERM')
    expect(await closed).toBe(130)
    expect(() => process.kill(grandchild, 0)).toThrow(/ESRCH/)
  }, 20000)
})
