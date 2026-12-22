import { spawn, type ChildProcess } from 'node:child_process'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// One port for each process, so checks running in two checkouts don't collide.
const PORT = 20_000 + (process.pid % 20_000)
const BASE = `http://localhost:${PORT}`

let server: ChildProcess

beforeAll(async () => {
  server = spawn('node_modules/.bin/tsx', ['e2e/mock-reddit/server.ts'], {
    env: { ...process.env, MOCK_REDDIT_PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await new Promise((resolve, reject) => {
    server.stdout?.once('data', resolve)
    server.once('exit', () => reject(new Error('The mock Reddit did not start')))
  })
}, 30_000)

afterAll(() => {
  server.kill()
})

describe('mock Reddit', () => {
  const me = (token?: string) =>
    fetch(`${BASE}/api/v1/me`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    }).then((response) => response.status)

  it('answers the API only for a token it issued', async () => {
    expect(await me()).toBe(401)
    expect(await me('mock-access-forged')).toBe(401)
    const issued = (await (
      await fetch(`${BASE}/api/v1/access_token`, {
        method: 'POST',
        body: new URLSearchParams({ grant_type: 'authorization_code' }),
      })
    ).json()) as { access_token: string }
    expect(await me(issued.access_token)).toBe(200)
  })
})
