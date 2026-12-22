import 'server-only'

import { ProcessingMessage } from './schemas/responses'

/*
 * Reddit answers a picture or video post with a socket instead of the post's address. This waits
 * on it briefly, with Node's own WebSocket.
 */

const WAIT_MS = 8000
const HOSTS = ['.redditmedia.com', '.reddit.com']

export type Processing = { postId: string } | 'failed' | null

/**
 * The new post's id, `failed` when Reddit couldn't process the file, or null when it doesn't say
 * in time. Only `wss` on Reddit's own hosts is opened.
 */
export function waitForPost(address: string, waitMs = WAIT_MS): Promise<Processing> {
  const url = URL.parse(address)
  if (url?.protocol !== 'wss:' || !HOSTS.some((host) => url.hostname.endsWith(host))) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    let socket: WebSocket
    const timer = setTimeout(() => done(null), waitMs)
    function done(result: Processing) {
      clearTimeout(timer)
      socket?.close()
      resolve(result)
    }
    try {
      socket = new WebSocket(url)
    } catch {
      done(null)
      return
    }
    socket.addEventListener('error', () => done(null))
    socket.addEventListener('close', () => done(null))
    socket.addEventListener('message', ({ data }) => {
      let json: unknown
      try {
        json = JSON.parse(String(data))
      } catch {
        return done(null)
      }
      const message = ProcessingMessage.safeParse(json)
      if (!message.success) return done(null)
      if (message.data.type === 'failed') return done('failed')
      const id = /\/comments\/([a-z0-9]+)/.exec(message.data.payload?.redirect ?? '')?.[1]
      done(id ? { postId: id } : null)
    })
  })
}
