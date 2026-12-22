import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  buildServiceWorker,
  DEPLOYMENT_MESSAGE,
  DEPLOYMENT_QUESTION,
  deploymentId,
  serviceWorkerEnabled,
} from '@/lib/browser/service-worker'

afterEach(() => vi.unstubAllEnvs())

describe('deploymentId', () => {
  it('is the commit Coolify built', () => {
    vi.stubEnv('SOURCE_COMMIT', 'abc123')
    vi.stubEnv('NEXT_DEPLOYMENT_ID', 'other')
    expect(deploymentId()).toBe('abc123')
  })

  it("falls back to Next's own id, then to empty", () => {
    vi.stubEnv('SOURCE_COMMIT', '')
    vi.stubEnv('NEXT_DEPLOYMENT_ID', 'next-id')
    expect(deploymentId()).toBe('next-id')
    vi.stubEnv('NEXT_DEPLOYMENT_ID', '')
    expect(deploymentId()).toBe('')
  })
})

describe('serviceWorkerEnabled', () => {
  it('is on unless SERVICE_WORKER is off, read each time it is asked', () => {
    vi.stubEnv('SERVICE_WORKER', 'off')
    expect(serviceWorkerEnabled()).toBe(false)
    vi.stubEnv('SERVICE_WORKER', 'on')
    expect(serviceWorkerEnabled()).toBe(true)
    vi.stubEnv('SERVICE_WORKER', undefined)
    expect(serviceWorkerEnabled()).toBe(true)
  })
})

describe('buildServiceWorker', () => {
  it('carries the deployment id, so each deployment changes the bytes', () => {
    const a = buildServiceWorker({ id: 'one', enabled: true })
    const b = buildServiceWorker({ id: 'two', enabled: true })
    expect(a).toContain('"one"')
    expect(a).not.toBe(b)
  })

  it('names the messages the page listens for', () => {
    const script = buildServiceWorker({ id: 'x', enabled: true })
    expect(script).toContain(`"${DEPLOYMENT_MESSAGE}"`)
    expect(script).toContain(`"${DEPLOYMENT_QUESTION}"`)
  })

  it('takes over at once but does not claim pages, and uses no storage', () => {
    const script = buildServiceWorker({ id: 'x', enabled: true })
    expect(script).toContain('skipWaiting')
    expect(script).not.toContain('claim(')
    expect(script).not.toMatch(/caches|indexedDB|localStorage/)
  })

  it('serves the offline screen as one page: noindex, light and dark, no outside file', () => {
    const script = buildServiceWorker({ id: 'x', enabled: true })
    const screen = JSON.parse(/const OFFLINE = (".*")/.exec(script)![1]!) as string
    expect(screen).toContain('name="robots" content="noindex"')
    expect(screen).toContain('light-dark(')
    expect(screen).toContain('<a href="">Try again</a>')
    expect(screen).not.toMatch(/<script|<link|src=|url\(|@import/)
  })

  it('is a removal worker when off: no fetch handler, unregisters itself', () => {
    const script = buildServiceWorker({ id: 'x', enabled: false })
    expect(script).not.toContain("'fetch'")
    expect(script).toContain('unregister()')
    expect(script).not.toMatch(/caches|indexedDB/)
  })
})
