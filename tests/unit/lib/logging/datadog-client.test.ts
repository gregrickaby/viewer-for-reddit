// @vitest-environment happy-dom
import { createRequire } from 'node:module'
import { datadogLogs, type LogsInitConfiguration } from '@datadog/browser-logs'
import { datadogRum, type RumInitConfiguration } from '@datadog/browser-rum-slim'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@datadog/browser-logs', () => ({
  datadogLogs: { init: vi.fn(), setGlobalContextProperty: vi.fn() },
}))
vi.mock('@datadog/browser-rum-slim', () => ({
  datadogRum: { init: vi.fn(), setGlobalContextProperty: vi.fn() },
}))

const URL_WITH_SEARCH = 'https://reddit-viewer.com/search?q=pandas&tab=posts'
const PROFILE_URL = 'https://reddit-viewer.com/user/pandafan'

/** Starts Datadog the way the site does and returns what each SDK was given. */
async function start(userAgent = 'Mozilla/5.0 Safari') {
  vi.stubEnv('DD_APPLICATION_ID', 'app')
  vi.stubEnv('DD_CLIENT_TOKEN', 'token')
  vi.stubGlobal('navigator', { userAgent, webdriver: false })
  vi.resetModules()
  await import('@/instrumentation-client')
  return {
    rum: vi.mocked(datadogRum.init).mock.calls[0]?.[0] as RumInitConfiguration,
    logs: vi.mocked(datadogLogs.init).mock.calls[0]?.[0] as LogsInitConfiguration,
  }
}

/** Runs the RUM `beforeSend` the SDK was given, which changes the event in place. */
async function sendRum(event: Record<string, unknown>) {
  const { rum } = await start()
  const kept = rum.beforeSend!(event as never, {} as never)
  return { kept, sent: JSON.stringify(event) }
}

async function sendLog(log: Record<string, unknown>) {
  const { logs } = await start()
  const send = logs.beforeSend as (log: unknown, context: unknown) => boolean
  return { kept: send(log, {}), sent: JSON.stringify(log) }
}

beforeEach(() => {
  vi.mocked(datadogRum.init).mockClear()
  vi.mocked(datadogLogs.init).mockClear()
  vi.unstubAllEnvs()
  document.body.innerHTML = ''
})

describe('RUM events', () => {
  const view = { url: URL_WITH_SEARCH, referrer: '/search?q=pandas', name: '/search' }

  it.each([
    ['view', { view: { ...view, performance: { lcp: { resource_url: URL_WITH_SEARCH } } } }],
    ['action', { view, action: { target: { name: URL_WITH_SEARCH } } }],
    ['resource', { view, resource: { url: `${URL_WITH_SEARCH}&_rsc=1` } }],
    [
      'error',
      {
        view,
        error: {
          source: 'network',
          message: `Failed ${URL_WITH_SEARCH}`,
          stack: `at ${URL_WITH_SEARCH}:1:2`,
          handling_stack: `at ${URL_WITH_SEARCH}`,
          resource: { url: URL_WITH_SEARCH, status_code: 500 },
        },
      },
    ],
    [
      'long_task',
      { view, long_task: { scripts: [{ source_url: URL_WITH_SEARCH, invoker: URL_WITH_SEARCH }] } },
    ],
    ['vital', { view, context: { page_load: { from: '/?next=%2Fsearch%3Fq%3Dpandas' } } }],
  ])('sends a %s event without the searched words', async (type, event) => {
    const { kept, sent } = await sendRum(structuredClone({ type, ...event }))
    expect(kept).toBe(true)
    expect(sent).not.toContain('pandas')
    expect(sent).toContain('redacted')
  })

  const profile = { url: PROFILE_URL, referrer: '/r/u_pandafan', name: '/user/[username]' }

  // Every field here is one the SDK lets `beforeSend` change.
  it.each([
    ['view', { view: { ...profile, performance: { lcp: { resource_url: PROFILE_URL } } } }],
    ['action', { view: profile, action: { target: { name: '/r/u_pandafan /u/pandafan' } } }],
    ['resource', { view: profile, resource: { url: `${PROFILE_URL}/m/plants?_rsc=1` } }],
    [
      'error',
      {
        view: profile,
        error: {
          source: 'network',
          message: `Failed ${PROFILE_URL}`,
          stack: `at ${PROFILE_URL}:1:2`,
          handling_stack: `at ${PROFILE_URL}`,
          resource: { url: PROFILE_URL, status_code: 500 },
        },
      },
    ],
    [
      'view',
      {
        view: profile,
        context: {
          page_load: { previous: { path: '/user/pandafan' } },
          from: '/?next=%2Fuser%2Fpandafan',
        },
      },
    ],
  ])('sends a %s event without the username', async (type, event) => {
    const { kept, sent } = await sendRum(structuredClone({ type, ...event }))
    expect(kept).toBe(true)
    expect(sent).not.toContain('pandafan')
    expect(sent).toContain('redacted')
    // The view's name is the route pattern, which RUM groups by.
    expect(sent).toContain('"name":"/user/[username]"')
  })

  it.each([{ message: PROFILE_URL }, { message: 'x', stack: 'at /r/u_pandafan' }])(
    'drops an error whose cause holds a username: %o',
    async (cause) => {
      const error = { source: 'custom', message: 'boom', causes: [cause] }
      expect((await sendRum({ type: 'error', error })).kept).toBe(false)
    },
  )

  // The SDK throws away changes to `causes`, so such an error can only be dropped.
  it.each([{ message: URL_WITH_SEARCH }, { message: 'x', stack: `at ${URL_WITH_SEARCH}` }])(
    'drops an error whose cause holds searched words: %o',
    async (cause) => {
      const error = { source: 'custom', message: 'boom', causes: [cause] }
      expect((await sendRum({ type: 'error', error })).kept).toBe(false)
    },
  )

  it('keeps an error whose causes hold none', async () => {
    const error = { source: 'custom', message: 'boom', causes: [{ message: 'offline' }] }
    expect((await sendRum({ type: 'error', error })).kept).toBe(true)
  })

  it.each([
    { source: 'console', message: 'boom' },
    { source: 'network', resource: { status_code: 0, url: '/home?_rsc=1' } },
    { source: 'source', message: 'ResizeObserver loop limit exceeded' },
    { source: 'report', message: 'intervention: blocked' },
    { source: 'source', message: 'boom', stack: 'at https://ads.example/x.js' },
  ])('still drops noise: %o', async (error) => {
    expect((await sendRum({ type: 'error', error })).kept).toBe(false)
  })
})

describe('browser logs', () => {
  it('cleans the message, addresses, stack, and custom fields', async () => {
    const { kept, sent } = await sendLog({
      status: 'warn',
      origin: 'logger',
      message: `[x] ${URL_WITH_SEARCH}`,
      reason: `Error: ${URL_WITH_SEARCH}`,
      error: { stack: `at ${URL_WITH_SEARCH}` },
      http: { url: URL_WITH_SEARCH },
      view: { url: URL_WITH_SEARCH, referrer: URL_WITH_SEARCH },
    })
    expect(kept).toBe(true)
    expect(sent).not.toContain('pandas')
    expect(sent).toContain('tab=posts')
  })

  it('sends no username in any field', async () => {
    const { kept, sent } = await sendLog({
      status: 'warn',
      origin: 'logger',
      message: `[x] ${PROFILE_URL}`,
      error: { stack: `at ${PROFILE_URL}` },
      http: { url: `${PROFILE_URL}?tab=comments` },
      view: { url: PROFILE_URL, referrer: '/?next=%2Fuser%2Fpandafan' },
      page_load: { previous: { path: '/user/pandafan/m/plants' } },
    })
    expect(kept).toBe(true)
    expect(sent).not.toContain('pandafan')
    expect(sent).toContain('tab=comments')
  })

  it('never sends the body of a failed response, which can hold page text', async () => {
    const { sent } = await sendLog({
      status: 'error',
      origin: 'network',
      message: `Fetch error GET ${URL_WITH_SEARCH}`,
      error: { stack: '<h1>No results match "pandas"</h1>' },
      http: { url: URL_WITH_SEARCH, status_code: 500 },
    })
    expect(sent).not.toContain('pandas')
  })

  it('keeps the stack of a request that got no response', async () => {
    const { sent } = await sendLog({
      status: 'error',
      origin: 'network',
      message: 'Fetch error GET /home',
      error: { stack: 'TypeError: Load failed' },
      http: { url: '/home', status_code: 0 },
    })
    expect(sent).toContain('Load failed')
  })

  it.each([
    { origin: 'network', http: { status_code: 0, url: '/home?_rsc=1' } },
    { origin: 'network', http: { status_code: 0, url: 'https://doubleclick.net/x' } },
    { origin: 'source', message: 'ResizeObserver loop limit exceeded' },
    { origin: 'report', message: 'intervention: blocked' },
    { origin: 'source', message: 'boom', error: { stack: 'at https://ads.example/x.js' } },
  ])('still drops noise: %o', async (log) => {
    expect((await sendLog({ status: 'error', ...log })).kept).toBe(false)
  })
})

describe('clicks', () => {
  // The SDK's own naming code, run with the privacy options the site passes it.
  const sdk = createRequire(import.meta.url)
  const core = '@datadog/browser-rum-core/cjs/domain'
  const { getActionNameFromElement } = sdk(`${core}/action/getActionNameFromElement`)
  const { getComposedPathSelector } = sdk(`${core}/action/getComposedPathSelector`)
  const { getNodePrivacyLevel } = sdk(`${core}/privacy`)

  async function click(html: string) {
    const { rum } = await start()
    document.body.innerHTML = html
    const target = document.querySelector('[data-target]')!
    const level = getNodePrivacyLevel(target, rum.defaultPrivacyLevel)
    const path: Element[] = []
    for (let node: Element | null = target; node; node = node.parentElement) path.push(node)
    return {
      name: getActionNameFromElement(target, rum, level).name as string,
      selector: getComposedPathSelector(path, rum) as string,
    }
  }

  it.each([
    '<a data-target href="/user/pandafan" title="pandafan">u/pandafan</a>',
    '<button data-target aria-label="Follow u/pandafan">pandafan</button>',
    '<a href="/user/pandafan"><span data-target data-author="pandafan">pandafan</span></a>',
    '<input data-target type="submit" value="pandafan" name="pandafan">',
  ])('sends no username or page text for %s', async (html) => {
    const { name, selector } = await click(html)
    expect(`${name} ${selector}`).not.toContain('pandafan')
    expect(name).toBe('Masked Element')
  })

  it('keeps the fixed name of a control that declares one', async () => {
    const { name } = await click(
      '<button data-dd-action-name="Join" aria-label="Join r/pandafan"><span data-target>Join</span></button>',
    )
    expect(name).toBe('Join')
  })
})

describe('when to start', () => {
  it('stays off for bots', async () => {
    await start('Mozilla/5.0 HeadlessChrome')
    expect(datadogRum.init).not.toHaveBeenCalled()
    expect(datadogLogs.init).not.toHaveBeenCalled()
  })
})

describe('server traces', () => {
  it('starts with query strings left out of span addresses', () => {
    const { scripts } = createRequire(import.meta.url)('../../../../package.json')
    expect(scripts.start).toContain("DD_TRACE_OBFUSCATION_QUERY_STRING_REGEXP='.*'")
    expect(scripts.start).toContain('--require dd-trace/init')
  })
})
