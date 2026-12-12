import { describe, expect, it, vi } from 'vitest'

import { env } from '@/lib/env'

const stub = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }
const createLogger = vi.fn(() => stub)
vi.mock('@gregrickaby/next-datadog/server', () => ({ createLogger }))

describe('logger', () => {
  it('builds the shared logger from the validated environment', async () => {
    const { logger } = await import('@/lib/logger')
    expect(createLogger).toHaveBeenCalledWith({
      service: env.DD_SERVICE,
      site: env.DD_SITE,
      env: env.DD_ENV,
      apiKey: env.DD_API_KEY,
    })
    expect(logger).toBe(stub)
  })
})
