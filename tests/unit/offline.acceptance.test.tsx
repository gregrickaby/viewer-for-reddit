// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { AppUpdater } from '@/components/islands/app-updater'

/*
 * Install, self-update and the offline screen (#876), through public interfaces only:
 *  - `GET /sw.js` (the route handler), whose text runs in a small fake worker scope;
 *  - `<AppUpdater deploymentId enabled />`, the island the signed-in layout mounts, driven
 *    through a fake `navigator.serviceWorker` that runs the real worker text.
 * The switch is the `SERVICE_WORKER` variable: `off` turns the worker off, anything else
 * (including unset) leaves it on.
 */

const ORIGIN = 'https://localhost:3000'

vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  connection: async () => {},
}))

interface Stored {
  url: string
  text: string
}

interface FakeClient {
  id: string
  type: 'window'
  url: string
  postMessage: (data: unknown) => void
}

interface FetchEventLike {
  request: { url: string; method: string; mode: string; destination: string; headers: Headers }
  preloadResponse: Promise<Response | undefined>
  respondWith: (response: Response | Promise<Response>) => void
  waitUntil: (work: Promise<unknown>) => void
}

/** Sets the deployment id both ways a server could learn it, and the off switch. */
function configureServer({ id, off = false }: { id: string; off?: boolean }) {
  vi.stubEnv('SOURCE_COMMIT', id)
  vi.stubEnv('NEXT_DEPLOYMENT_ID', id)
  vi.stubEnv('SERVICE_WORKER', off ? 'off' : 'on')
}

/** The text `/sw.js` answers with, read through the route handler as a fresh server would. */
async function readWorkerText(): Promise<string> {
  vi.resetModules()
  const { GET } = await import('@/app/sw.js/route')
  const response = await GET(new Request(`${ORIGIN}/sw.js`))
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toMatch(/javascript/)
  return response.text()
}

type Listener = (event: Record<string, unknown>) => void

/** Runs worker text in a scope that records what the worker asks of its host. */
function runWorker(
  source: string,
  options: {
    fetch?: (input: unknown) => Promise<Response>
    clients?: FakeClient[]
    /** Whether the host already has a controller for the pages. */
    controlled?: () => boolean
    onSkipWaiting?: () => void
  } = {},
) {
  const listeners = new Map<string, Listener[]>()
  const stored: Stored[] = []
  const pending: Promise<unknown>[] = []
  const fetchStub = vi.fn(options.fetch ?? (async () => new Response('online')))

  const record = async (key: unknown, value: Response | string) => {
    const url = typeof key === 'string' ? key : String((key as { url?: string }).url ?? key)
    const text = typeof value === 'string' ? value : await value.clone().text()
    stored.push({ url, text })
  }
  const cache = {
    put: vi.fn((key: unknown, response: Response) => record(key, response)),
    add: vi.fn(async (key: unknown) => record(key, await fetchStub(key))),
    addAll: vi.fn(async (keys: unknown[]) => {
      for (const key of keys) await record(key, await fetchStub(key))
    }),
    match: vi.fn(async () => undefined),
    keys: vi.fn(async () => []),
    delete: vi.fn(async () => false),
  }
  const caches = {
    open: vi.fn(async () => cache),
    match: vi.fn(async () => undefined),
    keys: vi.fn(async () => []),
    has: vi.fn(async () => false),
    delete: vi.fn(async () => false),
  }
  const indexedDB = { open: vi.fn(), deleteDatabase: vi.fn() }
  const unregister = vi.fn(async () => true)
  const skipWaiting = vi.fn(async () => {
    options.onSkipWaiting?.()
  })
  const claim = vi.fn(async () => {})
  const registration = {
    scope: `${ORIGIN}/`,
    unregister,
    navigationPreload: { enable: vi.fn(async () => {}), disable: vi.fn(async () => {}) },
  }
  const clients = {
    claim,
    matchAll: vi.fn(async (query?: { includeUncontrolled?: boolean }) =>
      query?.includeUncontrolled || claim.mock.calls.length > 0 || options.controlled?.()
        ? (options.clients ?? [])
        : [],
    ),
    get: vi.fn(async () => undefined),
    openWindow: vi.fn(async () => null),
  }
  const scope = {
    addEventListener: (type: string, listener: Listener) =>
      listeners.set(type, [...(listeners.get(type) ?? []), listener]),
    removeEventListener: () => {},
    skipWaiting,
    clients,
    registration,
    caches,
    indexedDB,
    fetch: fetchStub,
    location: new URL(`${ORIGIN}/sw.js`),
    origin: ORIGIN,
  }
  const names = [...Object.keys(scope), 'self']
  new Function(...names, source)(...Object.values(scope), scope)

  /** Delivers an event and waits for everything the worker handed to `waitUntil`. */
  async function dispatch(type: string, extra: Record<string, unknown> = {}) {
    const event: Record<string, unknown> = {
      type,
      waitUntil: (work: Promise<unknown>) => pending.push(Promise.resolve(work)),
      ...extra,
    }
    for (const listener of listeners.get(type) ?? []) listener(event)
    await Promise.all(pending.splice(0))
    return event
  }

  /** Sends a navigation or other request through the worker; reports whether it answered. */
  async function request(
    url: string,
    { mode = 'navigate', method = 'GET', destination = 'document' } = {},
  ) {
    let answer: Response | Promise<Response> | undefined
    let listening = true
    const event: FetchEventLike = {
      request: { url, method, mode, destination, headers: new Headers() },
      preloadResponse: Promise.resolve(undefined),
      respondWith: (response) => {
        if (!listening || answer !== undefined) {
          throw new DOMException('respondWith() called late or twice', 'InvalidStateError')
        }
        answer = response
      },
      waitUntil: (work) => pending.push(Promise.resolve(work)),
    }
    for (const listener of listeners.get('fetch') ?? []) listener(event as never)
    listening = false
    const response = answer === undefined ? undefined : await answer
    await Promise.all(pending.splice(0))
    return { handled: answer !== undefined, response }
  }

  return {
    dispatch,
    request,
    listens: (type: string) => (listeners.get(type) ?? []).length > 0,
    message: (data: unknown, source: FakeClient) => dispatch('message', { data, source }),
    stored,
    caches,
    cache,
    indexedDB,
    unregister,
    skipWaiting,
    claim,
    fetchStub,
  }
}

const OFFLINE = new TypeError('Failed to fetch')

/**
 * What a page loads from another file or host: any `src`, `srcset` or stylesheet link that
 * isn't a `data:` URI, any `url()` or `@import` in CSS that isn't one. Inline styles, inline
 * scripts and the "Try again" link are fine.
 */
function outsideReferences(page: Document): string[] {
  const found: string[] = []
  const external = (value: string) => !/^\s*data:/i.test(value)
  for (const element of page.querySelectorAll('[src], [srcset]')) {
    for (const name of ['src', 'srcset']) {
      const value = element.getAttribute(name)
      if (value !== null && external(value)) found.push(`${element.localName}[${name}]=${value}`)
    }
  }
  for (const link of page.querySelectorAll('link[href]')) {
    const href = link.getAttribute('href') ?? ''
    if (external(href)) found.push(`link=${href}`)
  }
  const css = [
    ...[...page.querySelectorAll('style')].map((style) => style.textContent ?? ''),
    ...[...page.querySelectorAll('[style]')].map((element) => element.getAttribute('style') ?? ''),
  ].join('\n')
  if (/@import/i.test(css)) found.push('@import')
  for (const match of css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)) {
    if (external(match[2] ?? '')) found.push(`url(${match[2]})`)
  }
  return found
}

describe('the offline screen', () => {
  beforeEach(() => configureServer({ id: 'deploy-1' }))
  afterEach(() => vi.unstubAllEnvs())

  it.each([`${ORIGIN}/home`, `${ORIGIN}/r/typescript/top?t=week`])(
    'shows "You\'re offline" and a "Try again" link to %s when a page load fails',
    async (url) => {
      const worker = runWorker(await readWorkerText(), {
        fetch: async () => {
          throw OFFLINE
        },
      })
      await worker.dispatch('install')
      await worker.dispatch('activate')

      const { handled, response } = await worker.request(url)

      expect(handled).toBe(true)
      expect(response?.headers.get('content-type')).toMatch(/text\/html/)
      const page = new DOMParser().parseFromString((await response?.text()) ?? '', 'text/html')
      expect(page.body.textContent).toContain("You're offline")
      const retry = [...page.querySelectorAll('a')].find((a) =>
        /try again/i.test(a.textContent ?? ''),
      )
      expect(retry).toBeDefined()
      expect(new URL(retry?.getAttribute('href') ?? '', url).href).toBe(url)
      expect(outsideReferences(page)).toEqual([])
    },
  )

  it.each([200, 404, 500, 503])(
    'passes an online page load through unchanged, including status %i',
    async (status) => {
      const upstream = new Response('<h1>from the server</h1>', { status })
      const worker = runWorker(await readWorkerText(), { fetch: async () => upstream })
      await worker.dispatch('install')
      await worker.dispatch('activate')

      const { handled, response } = await worker.request(`${ORIGIN}/home`)

      if (handled) {
        expect(response).toBe(upstream)
        expect(response?.status).toBe(status)
      }
      expect(await upstream.clone().text()).toBe('<h1>from the server</h1>')
    },
  )

  it('stores nothing but the offline screen: no signed-in page, no Reddit data', async () => {
    const worker = runWorker(await readWorkerText(), {
      fetch: async (input) => {
        const url = String((input as { url?: string }).url ?? input)
        if (url.endsWith('/offline-now')) throw OFFLINE
        return new Response(`signed-in page for ${url} with u/someone private feed`)
      },
    })
    await worker.dispatch('install')
    await worker.dispatch('activate')

    await worker.request(`${ORIGIN}/home`)
    await worker.request(`${ORIGIN}/r/typescript`)
    await worker.request(`${ORIGIN}/_next/data/page.rsc`, { mode: 'cors', destination: '' })
    await worker.request('https://oauth.reddit.test/r/typescript/hot.json', {
      mode: 'cors',
      destination: '',
    })
    await worker.request(`${ORIGIN}/home`, { method: 'POST' })
    await worker.request(`${ORIGIN}/offline-now`)

    expect(worker.indexedDB.open).not.toHaveBeenCalled()
    for (const entry of worker.stored) {
      expect(entry.text).toContain("You're offline")
      expect(entry.text).not.toMatch(/signed-in page|private feed|someone/)
    }
    expect(worker.caches.delete).not.toHaveBeenCalled()
  })
})

describe('the off switch, on the worker', () => {
  beforeEach(() => configureServer({ id: 'deploy-1', off: true }))
  afterEach(() => vi.unstubAllEnvs())

  it('handles no requests, unregisters itself and deletes nothing it did not make', async () => {
    const worker = runWorker(await readWorkerText(), {
      fetch: async () => {
        throw OFFLINE
      },
    })
    await worker.dispatch('install')
    await worker.dispatch('activate')

    expect(worker.listens('fetch')).toBe(false)
    const { handled } = await worker.request(`${ORIGIN}/home`)
    expect(handled).toBe(false)
    expect(worker.unregister).toHaveBeenCalled()
    expect(worker.caches.delete).not.toHaveBeenCalled()
    expect(worker.stored).toEqual([])
  })
})

/*
 * A browser's service worker host: it fetches `/sw.js`, runs the text it gets in a worker
 * scope, fires install and activate, and delivers the messages the worker posts to the page.
 * A changed script is a new worker; the same bytes are not.
 */
function installFakeServiceWorkerHost() {
  const pageMessages = new EventTarget()
  const client: FakeClient = {
    id: 'page-1',
    type: 'window',
    url: `${ORIGIN}/home`,
    postMessage: (data) => {
      pageMessages.dispatchEvent(new MessageEvent('message', { data }))
    },
  }
  const container = Object.assign(new EventTarget(), {
    controller: null as unknown,
    addEventListener: pageMessages.addEventListener.bind(pageMessages),
    removeEventListener: pageMessages.removeEventListener.bind(pageMessages),
  })
  const registration = Object.assign(new EventTarget(), {
    scope: `${ORIGIN}/`,
    active: null as unknown,
    installing: null as unknown,
    waiting: null as unknown,
    navigationPreload: { enable: vi.fn(async () => {}), disable: vi.fn(async () => {}) },
    unregister: vi.fn(async () => {
      registered = false
      return true
    }),
    update: vi.fn(async () => {
      await check()
      return registration
    }),
  })
  let registered = false
  let current: { source: string; run: ReturnType<typeof runWorker> } | null = null
  let resolveReady: (value: typeof registration) => void = () => {}
  const ready = new Promise<typeof registration>((resolve) => (resolveReady = resolve))

  async function activate(source: string) {
    const previous = current
    let skipRequested = false
    let installed = false
    let finished = false
    let finish: () => Promise<void> = async () => {}
    const run = runWorker(source, {
      clients: [client],
      controlled: () => container.controller !== null,
      onSkipWaiting: () => {
        skipRequested = true
        if (installed && !finished) void finish()
      },
    })
    const worker = Object.assign(new EventTarget(), {
      state: 'installing',
      scriptURL: `${ORIGIN}/sw.js`,
      postMessage: (data: unknown) => void run.message(data, client),
    })
    const step = (state: string) => {
      worker.state = state
      worker.dispatchEvent(new Event('statechange'))
    }
    finish = async () => {
      finished = true
      step('activating')
      await run.dispatch('activate')
      step('activated')
      registration.waiting = null
      registration.active = worker
      current = { source, run }
      if (container.controller !== null || run.claim.mock.calls.length > 0) {
        container.controller = worker
        pageMessages.dispatchEvent(new Event('controllerchange'))
      }
    }
    registration.installing = worker
    if (previous) registration.dispatchEvent(new Event('updatefound'))
    await run.dispatch('install')
    step('installed')
    installed = true
    registration.installing = null
    if (previous && !skipRequested) {
      registration.waiting = worker
      return
    }
    await finish()
  }

  async function check() {
    const source = await readWorkerText()
    if (current && current.source === source) return
    await activate(source)
  }

  Object.assign(container, {
    register: vi.fn(async () => {
      registered = true
      await activate(await readWorkerText())
      resolveReady(registration)
      return registration
    }),
    getRegistration: vi.fn(async () => (registered ? registration : undefined)),
    getRegistrations: vi.fn(async () => (registered ? [registration] : [])),
    ready,
  })
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container })

  return {
    registration,
    /** What the browser still has registered. */
    registrations: async () => (registered ? [registration] : []),
    /** An old visitor whose browser already holds a worker from an earlier deployment. */
    preinstall: async () => {
      registered = true
      await activate(await readWorkerText())
      resolveReady(registration)
    },
  }
}

let visibility: 'visible' | 'hidden' = 'visible'

/** The person leaves the app and comes back a while later. */
async function returnToApp(awayMs = 120_000) {
  visibility = 'hidden'
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(awayMs)
  visibility = 'visible'
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(1000)
  })
}

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000)
  })
}

describe('updating the app on return', () => {
  /** Every way of loading this same page again: reload, assign, replace, setting href. */
  let reload: Mock<() => void>

  beforeEach(() => {
    vi.useFakeTimers()
    visibility = 'visible'
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    })
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => visibility !== 'visible',
    })
    reload = vi.fn<() => void>()
    const here = `${ORIGIN}/home`
    const goTo = (url: string | URL) => {
      if (new URL(String(url), here).href === here) reload()
    }
    const location = {
      origin: ORIGIN,
      pathname: '/home',
      search: '',
      hash: '',
      reload: () => reload(),
      assign: goTo,
      replace: goTo,
    }
    Object.defineProperty(location, 'href', { get: () => here, set: goTo, enumerable: true })
    Object.defineProperty(window, 'location', { configurable: true, value: location })
    window.sessionStorage.clear()
    configureServer({ id: 'deploy-1' })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('reloads on return once a newer deployment is live', async () => {
    installFakeServiceWorkerHost()
    render(<AppUpdater deploymentId="deploy-1" enabled />)
    await settle()

    await returnToApp()
    expect(reload).not.toHaveBeenCalled()

    configureServer({ id: 'deploy-2' })
    await returnToApp()

    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not reload while a comment is being written, and does on the next return after', async () => {
    installFakeServiceWorkerHost()
    const { getByLabelText } = render(
      <>
        <form>
          <textarea aria-label="Comment" defaultValue="" />
        </form>
        <AppUpdater deploymentId="deploy-1" enabled />
      </>,
    )
    await settle()
    const field = getByLabelText('Comment') as HTMLTextAreaElement
    fireEvent.input(field, { target: { value: 'half a comment' } })

    configureServer({ id: 'deploy-2' })
    await returnToApp()
    await returnToApp()
    expect(reload).not.toHaveBeenCalled()

    fireEvent.input(field, { target: { value: '' } })
    await returnToApp()

    expect(reload).toHaveBeenCalledTimes(1)
  })
})

describe('the off switch, on the page', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    visibility = 'visible'
    configureServer({ id: 'deploy-1' })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('leaves no worker registered when the browser already had one', async () => {
    const host = installFakeServiceWorkerHost()
    await host.preinstall()

    render(<AppUpdater deploymentId="deploy-1" enabled={false} />)
    await settle()

    expect(await host.registrations()).toEqual([])
  })

  it('leaves no worker registered when none was installed', async () => {
    const host = installFakeServiceWorkerHost()

    render(<AppUpdater deploymentId="deploy-1" enabled={false} />)
    await settle()

    expect(await host.registrations()).toEqual([])
  })
})
