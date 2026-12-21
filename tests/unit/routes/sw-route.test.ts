import { afterEach, describe, expect, it, vi } from 'vitest'

const connection = vi.fn(async () => {})
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  connection,
}))

const request = new Request('https://localhost:3000/sw.js')
const { GET } = await import('@/app/sw.js/route')

afterEach(() => vi.unstubAllEnvs())

describe('GET /sw.js', () => {
  it('waits for a real request before reading the switch and the id', async () => {
    vi.stubEnv('SOURCE_COMMIT', 'abc123')
    vi.stubEnv('SERVICE_WORKER', 'on')
    const order: string[] = []
    connection.mockImplementationOnce(async () => {
      order.push('connection')
    })
    const response = await GET(request)
    order.push('done')
    expect(order).toEqual(['connection', 'done'])
    expect(await response.text()).toContain('"abc123"')
  })

  it('is JavaScript the browser rechecks on every visit', async () => {
    const response = await GET(request)
    expect(response.headers.get('content-type')).toMatch(/^text\/javascript/)
    expect(response.headers.get('cache-control')).toBe('no-cache')
    expect(response.headers.get('service-worker-allowed')).toBe('/')
  })

  it('serves the removal worker when switched off, without a rebuild', async () => {
    vi.stubEnv('SERVICE_WORKER', 'off')
    const off = await (await GET(request)).text()
    vi.stubEnv('SERVICE_WORKER', 'on')
    const on = await (await GET(request)).text()
    expect(off).not.toContain("'fetch'")
    expect(on).toContain("'fetch'")
  })
})
