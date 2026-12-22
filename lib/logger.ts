import 'server-only'

import { createLogger, type Logger } from '@gregrickaby/next-datadog/server'

import { env } from '@/lib/env'
import { scrubStrings, scrubText } from '@/lib/logging/scrub-private'

const shared = createLogger({
  service: env.DD_SERVICE,
  site: env.DD_SITE,
  env: env.DD_ENV,
  apiKey: env.DD_API_KEY,
})

type Fields = Parameters<Logger['info']>[1]

/** A copy of the fields as they will be sent, cleaned: the caller's objects stay as they were. */
function scrubFields(fields: Fields): Fields {
  if (!fields) return fields
  try {
    const copy = JSON.parse(JSON.stringify(fields)) as NonNullable<Fields>
    scrubStrings(copy)
    return copy
  } catch {
    // A logging failure must never break the request, and the raw fields could hold a name.
    return { fields: 'unreadable' }
  }
}

/** One level of the shared logger, with usernames and searched words taken out of what it sends. */
function scrubbed(level: keyof Logger): Logger['info'] {
  return (message, fields) => shared[level](scrubText(message), scrubFields(fields))
}

/** Server logs for Datadog. Without `DD_API_KEY`, or outside production, entries go to the console. */
export const logger: Logger = {
  debug: scrubbed('debug'),
  info: scrubbed('info'),
  warn: scrubbed('warn'),
  error: scrubbed('error'),
}
