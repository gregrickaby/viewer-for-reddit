import { afterEach, describe, expect, it, vi } from 'vitest'

import { onRequestError, register } from '@/instrumentation'

const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }
vi.mock('@/lib/logger', () => ({ logger }))

const handler = vi.fn()
const createOnRequestError = vi.fn(() => handler)
const registerHeartbeat = vi.fn()
vi.mock('@gregrickaby/next-datadog/server', () => ({ createOnRequestError, registerHeartbeat }))

const scrubTraces = vi.fn()
vi.mock('@/lib/logging/trace-scrub', () => ({ scrubTraces }))

afterEach(() => {
  vi.unstubAllEnvs()
  createOnRequestError.mockClear()
  registerHeartbeat.mockClear()
  handler.mockClear()
  scrubTraces.mockClear()
})

describe('register', () => {
  it.each(['production', 'development'])(
    'scrubs traces on the Node runtime in %s',
    async (mode) => {
      vi.stubEnv('NEXT_RUNTIME', 'nodejs')
      vi.stubEnv('NODE_ENV', mode)
      await register()
      expect(scrubTraces).toHaveBeenCalled()
    },
  )

  it('leaves the tracer alone on the edge runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge')
    await register()
    expect(scrubTraces).not.toHaveBeenCalled()
  })

  it('starts the heartbeat on the Node runtime in production', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs')
    vi.stubEnv('NODE_ENV', 'production')
    await register()
    expect(registerHeartbeat).toHaveBeenCalledWith(logger)
  })

  it('skips the heartbeat in development', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs')
    vi.stubEnv('NODE_ENV', 'development')
    await register()
    expect(registerHeartbeat).not.toHaveBeenCalled()
  })

  it('skips the heartbeat on the edge runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge')
    vi.stubEnv('NODE_ENV', 'production')
    await register()
    expect(registerHeartbeat).not.toHaveBeenCalled()
  })
})

describe('onRequestError', () => {
  const args = [
    new Error('boom'),
    { path: '/r/test?code=secret', method: 'GET', headers: {} },
    {
      routerKind: 'App Router',
      routePath: '/r/[name]',
      routeType: 'render',
      renderSource: 'react-server-components',
      revalidateReason: undefined,
    },
  ] as unknown as Parameters<typeof onRequestError>

  it('delegates to the package handler on the Node runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs')
    await onRequestError(...args)
    expect(createOnRequestError).toHaveBeenCalledWith(logger)
    expect(handler).toHaveBeenCalledWith(...args)
  })

  it('does nothing on the edge runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge')
    await onRequestError(...args)
    expect(handler).not.toHaveBeenCalled()
  })
})
