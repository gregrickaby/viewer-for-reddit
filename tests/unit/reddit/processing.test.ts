import { afterEach, describe, expect, it, vi } from 'vitest'

const { waitForPost } = await import('@/lib/reddit/processing')

class Socket extends EventTarget {
  static last: Socket
  closed = false
  constructor(readonly url: URL) {
    super()
    Socket.last = this
  }
  close() {
    this.closed = true
  }
  say(data: string) {
    this.dispatchEvent(Object.assign(new Event('message'), { data }))
  }
}

const address = 'wss://ws-1.wss.redditmedia.com/abc?m=x'
const wait = () => {
  vi.stubGlobal('WebSocket', Socket)
  return waitForPost(address, 50)
}

afterEach(() => vi.unstubAllGlobals())

describe('waitForPost', () => {
  it("reads the new post's id and closes the socket", async () => {
    const result = wait()
    Socket.last.say(
      JSON.stringify({
        type: 'success',
        payload: { redirect: 'https://www.reddit.com/r/pics/comments/abc1/title/' },
      }),
    )
    await expect(result).resolves.toEqual({ postId: 'abc1' })
    expect(Socket.last.closed).toBe(true)
  })

  it('says when Reddit could not process the file', async () => {
    const result = wait()
    Socket.last.say(JSON.stringify({ type: 'failed', payload: {} }))
    await expect(result).resolves.toBe('failed')
  })

  it.each(['not json', '{}', '{"type":"success","payload":{}}'])(
    'does not guess from %s',
    async (data) => {
      const result = wait()
      Socket.last.say(data)
      await expect(result).resolves.toBeNull()
    },
  )

  it.each(['error', 'close'])('gives up on %s', async (event) => {
    const result = wait()
    Socket.last.dispatchEvent(new Event(event))
    await expect(result).resolves.toBeNull()
  })

  it('gives up when nothing comes in time', async () => {
    await expect(wait()).resolves.toBeNull()
  })

  it('gives up when the socket cannot be made', async () => {
    vi.stubGlobal(
      'WebSocket',
      class {
        constructor() {
          throw new Error('no')
        }
      },
    )
    await expect(waitForPost(address, 50)).resolves.toBeNull()
  })

  it.each([
    'ws://ws-1.wss.redditmedia.com/a',
    'wss://evil.example/a',
    'wss://redditmedia.com.evil.example/a',
    'nonsense',
  ])('never opens %s', async (url) => {
    const opened = vi.fn()
    vi.stubGlobal('WebSocket', opened)
    await expect(waitForPost(url, 50)).resolves.toBeNull()
    expect(opened).not.toHaveBeenCalled()
  })
})
