import net from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { acquire } from '@/tools/lib/steps'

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

  it('takes the lock again once its holder is released', async () => {
    const lockPort = await freePort()
    const release = await acquire('one', { lockPort })
    release()
    const again = await acquire('two', { lockPort, pollMs: 20 })
    again()
  })
})
