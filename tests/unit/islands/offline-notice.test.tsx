// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { OfflineStatus } from '@/components/islands/offline-notice'

const { useOffline } = vi.hoisted(() => ({ useOffline: vi.fn() }))
vi.mock('next/offline', () => ({ useOffline }))

afterEach(cleanup)

describe('OfflineStatus', () => {
  it('keeps an empty polite region mounted while online', () => {
    useOffline.mockReturnValue(false)
    const { container } = render(<OfflineStatus />)
    const region = container.querySelector('[aria-live="polite"]')
    expect(region).not.toBeNull()
    expect(region?.childElementCount).toBe(0)
    expect(screen.queryByText(/You're offline/)).toBeNull()
  })

  it('shows a polite status while offline, and removes it when the connection returns', () => {
    useOffline.mockReturnValue(true)
    const { container, rerender } = render(<OfflineStatus />)
    const region = container.querySelector('[aria-live="polite"]')
    const bar = screen.getByText(/You're offline/)
    expect(region?.contains(bar)).toBe(true)
    expect(bar.textContent).toContain("You're offline")
    useOffline.mockReturnValue(false)
    rerender(<OfflineStatus />)
    expect(screen.queryByText(/You're offline/)).toBeNull()
    expect(container.querySelector('[aria-live="polite"]')).toBe(region)
  })
})
