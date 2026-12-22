import { describe, expect, it, vi } from 'vitest'

import { env } from '@/lib/env'

const stub = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }
const createLogger = vi.fn(() => stub)
vi.mock('@gregrickaby/next-datadog/server', () => ({ createLogger }))

const PATH = '/user/pandafan/m/plants'

describe('logger', () => {
  it('builds the shared logger from the validated environment', async () => {
    await import('@/lib/logger')
    expect(createLogger).toHaveBeenCalledWith({
      service: env.DD_SERVICE,
      site: env.DD_SITE,
      env: env.DD_ENV,
      apiKey: env.DD_API_KEY,
    })
  })

  it.each(['debug', 'info', 'warn', 'error'] as const)(
    'passes %s on without usernames or searched words, leaving what it was given alone',
    async (level) => {
      const { logger } = await import('@/lib/logger')
      const fields = {
        request: { method: 'GET', path: PATH },
        issues: [{ path: ['data', 0], message: 'at /r/u_pandafan/about' }],
        url: '/search?q=pandas',
        count: 2,
      }
      await logger[level](`Failed ${PATH}`, fields)
      expect(stub[level]).toHaveBeenLastCalledWith('Failed /user/redacted/m/redacted', {
        request: { method: 'GET', path: '/user/redacted/m/redacted' },
        issues: [{ path: ['data', 0], message: 'at /r/u_redacted/about' }],
        url: '/search?q=redacted',
        count: 2,
      })
      expect(fields.request.path).toBe(PATH)
    },
  )

  const circular: Record<string, unknown> = { path: PATH }
  circular.self = circular

  it.each([
    ['circular', circular],
    ['a BigInt', { path: PATH, id: 1n }],
  ])('still sends the message, and no raw fields, when they are %s', async (_, fields) => {
    const { logger } = await import('@/lib/logger')
    await logger.error(`Failed ${PATH}`, fields)
    expect(stub.error).toHaveBeenLastCalledWith('Failed /user/redacted/m/redacted', {
      fields: 'unreadable',
    })
  })

  it('passes a message with no fields on as it is', async () => {
    const { logger } = await import('@/lib/logger')
    await logger.info('[auth] signed in')
    expect(stub.info).toHaveBeenLastCalledWith('[auth] signed in', undefined)
  })
})
