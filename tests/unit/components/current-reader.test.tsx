// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const getUsername = vi.fn(async (): Promise<string | null> => 'fern')
vi.mock('@/lib/auth/session', () => ({ getUsername }))
vi.mock('@/lib/request-time', () => ({ requestTime: vi.fn(async () => 1) }))

const { LandingReader, ShellReader } = await import('@/components/shell/current-reader')

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('the reader a page tells the other tabs about', () => {
  it('is the signed-in name in the shell, still watched after the shell is gone', async () => {
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {})
    render(await ShellReader()).unmount()
    expect(localStorage.getItem('reader')).toBe('fern')

    // The reader is on the about page now, and another tab signs out.
    localStorage.setItem('reader', '')
    window.dispatchEvent(new StorageEvent('storage', { key: 'reader' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('is left alone by a shell with no session', async () => {
    getUsername.mockResolvedValueOnce(null)
    expect(await ShellReader()).toBeNull()
  })

  it('is nobody on the landing page without a session', async () => {
    localStorage.setItem('reader', 'fern')
    getUsername.mockResolvedValueOnce(null)
    render(await LandingReader())
    expect(localStorage.getItem('reader')).toBe('')
  })
})
