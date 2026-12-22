/*
 * Takes usernames out of APM spans, whose addresses hold them: `/user/<name>` pages and
 * Reddit API paths. It uses the hook each dd-trace plugin runs just before a span finishes.
 * `DD_TRACE_OBFUSCATION_QUERY_STRING_REGEXP` in `npm start` covers query strings.
 */
import tracer, { type Span } from 'dd-trace'

import { scrubText } from '@/lib/logging/scrub-private'

/** The tracer's types leave out reading tags back, which every version has had. */
interface TaggedContext {
  getTags?: () => Record<string, unknown>
}

/** An error whose message or stack held a name, copied without it. Others come back as they are. */
function scrubError(error: Error): Error {
  const message = scrubText(error.message)
  const stack = scrubText(error.stack ?? '')
  if (message === error.message && stack === (error.stack ?? '')) return error
  const copy = new Error(message)
  copy.name = error.name
  copy.stack = stack
  return copy
}

/** Cleans a finishing span's tags. Never throws: it runs inside the request. */
export function scrubSpan(span?: Span): void {
  if (!span) return
  try {
    const tags = (span.context() as TaggedContext).getTags?.()
    // Without the tags there's no telling what the address holds.
    if (!tags) return void span.setTag('http.url', 'redacted')
    for (const [key, value] of Object.entries(tags)) {
      if (typeof value === 'string') {
        const clean = scrubText(value)
        if (clean !== value) span.setTag(key, clean)
      } else if (value instanceof Error) {
        const clean = scrubError(value)
        if (clean !== value) span.setTag(key, clean)
      }
    }
  } catch {
    // A tracing failure must never break the request.
  }
}

/** Runs `scrubSpan` on the server's spans and on the calls it makes. */
export function scrubTraces(): void {
  const hooks = { request: scrubSpan }
  for (const plugin of ['http', 'next', 'fetch', 'undici'] as const) {
    tracer.use(plugin, { hooks })
  }
}
