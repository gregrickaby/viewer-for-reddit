import 'server-only'

import { createLogger } from '@gregrickaby/next-datadog/server'

import { env } from '@/lib/env'

/** Server logs for Datadog. Without `DD_API_KEY`, or outside production, entries go to the console. */
export const logger = createLogger({
  service: env.DD_SERVICE,
  site: env.DD_SITE,
  env: env.DD_ENV,
  apiKey: env.DD_API_KEY,
})
