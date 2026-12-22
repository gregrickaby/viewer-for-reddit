import type { Instrumentation } from 'next'

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  // Before the first request, so no span leaves with a username.
  const { scrubTraces } = await import('@/lib/logging/trace-scrub')
  scrubTraces()
  if (process.env.NODE_ENV !== 'production') return
  const { logger } = await import('@/lib/logger')
  const { registerHeartbeat } = await import('@gregrickaby/next-datadog/server')
  registerHeartbeat(logger)
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { logger } = await import('@/lib/logger')
  const { createOnRequestError } = await import('@gregrickaby/next-datadog/server')
  await createOnRequestError(logger)(...args)
}
