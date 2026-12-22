import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { promisify } from 'node:util'
import tracer from 'dd-trace'
import { describe, expect, it, vi } from 'vitest'

import { scrubSpan, scrubTraces } from '@/lib/logging/trace-scrub'

/** Runs the traced script against a stand-in Datadog Agent and returns what the Agent was sent. */
async function traces(scrub: 'on' | 'off'): Promise<string> {
  const received: Buffer[] = []
  const agent = createServer((request, response) => {
    request.on('data', (chunk: Buffer) => {
      if (request.url?.includes('/traces')) received.push(chunk)
    })
    request.on('end', () => response.end('{}'))
  })
  agent.listen(0)
  await once(agent, 'listening')
  try {
    await promisify(execFile)(
      process.execPath,
      ['--require', 'dd-trace/init', '--import', 'tsx', 'tests/helpers/traced-requests.ts'],
      {
        env: {
          ...process.env,
          NODE_OPTIONS: '',
          SCRUB: scrub,
          DD_TRACE_AGENT_URL: `http://127.0.0.1:${(agent.address() as AddressInfo).port}`,
          DD_TRACE_OBFUSCATION_QUERY_STRING_REGEXP: '.*',
          DD_INSTRUMENTATION_TELEMETRY_ENABLED: 'false',
          DD_REMOTE_CONFIGURATION_ENABLED: 'false',
        },
        timeout: 20_000,
      },
    )
  } finally {
    agent.closeAllConnections()
    agent.close()
  }
  return Buffer.concat(received).toString('latin1')
}

describe('server spans, under the real tracer', () => {
  it('reach the Agent with no username or query string', { timeout: 30_000 }, async () => {
    const sent = await traces('on')
    expect(sent).toContain('/user/redacted')
    expect(sent).toContain('/api/multi/user/redacted/m/redacted/r/u_redacted')
    expect(sent).toContain('/u/redacted/r/u_redacted')
    expect(sent).not.toMatch(/pandafan|mossfan|secretwords/)
  })

  // Without this, the test above would pass if the addresses never reached a span at all.
  it('would hold the names without the hooks', { timeout: 30_000 }, async () => {
    const sent = await traces('off')
    expect(sent).toContain('/user/pandafan')
    expect(sent).not.toContain('secretwords')
  })
})

function span(tags: Record<string, unknown>) {
  const setTag = vi.fn((key: string, value: unknown) => {
    tags[key] = value
  })
  return { tags, span: { context: () => ({ getTags: () => tags }), setTag } }
}

describe('scrubSpan', () => {
  it('takes names out of every tag, including an error still held as an object', () => {
    const error = new TypeError('no /user/pandafan')
    error.stack = 'TypeError: no /user/pandafan\n    at /r/u_pandafan:1:2'
    const { tags, span: fake } = span({
      'resource.name': 'GET /user/pandafan',
      'error.message': 'Failed /user/pandafan',
      'http.status_code': 500,
      error,
    })
    scrubSpan(fake as never)
    const sent = tags.error as Error
    expect(
      [tags['resource.name'], tags['error.message'], sent.message, sent.stack].join(),
    ).not.toContain('pandafan')
    expect(sent.name).toBe('TypeError')
    expect(tags['http.status_code']).toBe(500)
    expect(error.message).toContain('pandafan')
  })

  it('leaves an error without names as it is', () => {
    const error = new Error('offline')
    const { tags, span: fake } = span({ error })
    scrubSpan(fake as never)
    expect(tags.error).toBe(error)
  })

  it("replaces the address when the tracer's tags can't be read", () => {
    const setTag = vi.fn()
    scrubSpan({ context: () => ({}), setTag } as never)
    expect(setTag).toHaveBeenCalledWith('http.url', 'redacted')
  })
})

describe('scrubTraces', () => {
  // The traced script above makes no `next` span, which takes a running Next server.
  it('hooks every plugin whose spans hold an address', () => {
    const use = vi.spyOn(tracer, 'use').mockReturnValue(tracer)
    scrubTraces()
    expect(use.mock.calls).toEqual(
      ['http', 'next', 'fetch', 'undici'].map((plugin) => [
        plugin,
        { hooks: { request: scrubSpan } },
      ]),
    )
    use.mockRestore()
  })
})
