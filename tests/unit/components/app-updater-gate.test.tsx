// @vitest-environment happy-dom
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const props = vi.fn()
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  connection: async () => {},
}))
vi.mock('@/components/islands/app-updater', () => ({
  AppUpdater: (received: unknown) => {
    props(received)
    return null
  },
}))

const { AppUpdaterGate } = await import('@/components/shell/app-updater-gate')

afterEach(() => vi.unstubAllEnvs())

describe('AppUpdaterGate', () => {
  it('hands the island this deployment and the switch', async () => {
    vi.stubEnv('SOURCE_COMMIT', 'abc123')
    vi.stubEnv('SERVICE_WORKER', 'off')
    render(await AppUpdaterGate())
    expect(props).toHaveBeenCalledWith({ deploymentId: 'abc123', enabled: false })
  })
})
