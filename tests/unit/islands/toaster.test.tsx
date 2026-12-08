// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { dismissAll, getSnapshot, toast } from '@/lib/toasts'

const { Toaster } = await import('@/components/islands/toaster')

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  dismissAll()
  vi.useRealTimers()
})

const statusRegion = () => screen.getByRole('status')
const alertRegion = () => screen.getByRole('alert')

describe('Toaster', () => {
  it('renders both live regions before any toast', () => {
    render(<Toaster />)
    expect(statusRegion().textContent).toBe('')
    expect(alertRegion().textContent).toBe('')
  })

  it('opens the manual popover, and copes with a browser that lacks it', () => {
    const showPopover = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      configurable: true,
      value: showPopover,
    })
    render(<Toaster />)
    expect(showPopover).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[popover="manual"]')).not.toBeNull()
    cleanup()
    Reflect.deleteProperty(HTMLElement.prototype, 'showPopover')
    expect(() => render(<Toaster />)).not.toThrow()
  })

  it('puts successes in the status region and errors in the alert region', () => {
    render(<Toaster />)
    act(() => {
      toast({ message: 'Saved', tone: 'success' })
      toast({ message: 'Nope', tone: 'error' })
    })
    expect(within(statusRegion()).getByText('Saved')).toBeTruthy()
    expect(within(alertRegion()).getByText('Nope')).toBeTruthy()
    expect(within(statusRegion()).queryByText('Nope')).toBeNull()
  })

  it('closes a toast with its Close button', () => {
    render(<Toaster />)
    act(() => {
      toast({ message: 'Nope', tone: 'error' })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Close notification' }))
    expect(screen.queryByText('Nope')).toBeNull()
    expect(getSnapshot()).toEqual([])
  })

  it('removes a toast when its time runs out', () => {
    render(<Toaster />)
    act(() => {
      toast({ message: 'Saved', tone: 'success' })
    })
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.queryByText('Saved')).toBeNull()
  })

  it('pauses on hover', () => {
    render(<Toaster />)
    act(() => {
      toast({ message: 'Saved', tone: 'success' })
    })
    const item = screen.getByText('Saved').closest('[data-tone]')!
    fireEvent.mouseEnter(item)
    act(() => {
      vi.advanceTimersByTime(20_000)
    })
    expect(screen.getByText('Saved')).toBeTruthy()
    fireEvent.mouseLeave(item)
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.queryByText('Saved')).toBeNull()
  })

  it('reopens on top for a new toast, but not while focus is inside it', () => {
    const showPopover = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
      configurable: true,
      value: showPopover,
    })
    render(<Toaster />)
    act(() => {
      toast({ message: 'Locked.', tone: 'error' })
    })
    expect(showPopover).toHaveBeenCalledTimes(2)
    screen.getByRole('button', { name: 'Close notification' }).focus()
    act(() => {
      toast({ message: 'Saved', tone: 'success' })
    })
    expect(showPopover).toHaveBeenCalledTimes(2)
    cleanup()
    Reflect.deleteProperty(HTMLElement.prototype, 'showPopover')
  })

  it('pauses while focus is inside and resumes when it leaves', () => {
    render(<Toaster />)
    act(() => {
      toast({ message: 'Nope', tone: 'error' })
    })
    const item = screen.getByText('Nope').closest('[data-tone]')!
    const close = screen.getByRole('button', { name: 'Close notification' })
    fireEvent.focus(close)
    act(() => {
      vi.advanceTimersByTime(20_000)
    })
    expect(screen.getByText('Nope')).toBeTruthy()
    // Focus moving within the toast keeps it paused.
    fireEvent.blur(close, { relatedTarget: item })
    act(() => {
      vi.advanceTimersByTime(20_000)
    })
    expect(screen.getByText('Nope')).toBeTruthy()
    fireEvent.blur(close, { relatedTarget: document.body })
    act(() => {
      vi.advanceTimersByTime(8000)
    })
    expect(screen.queryByText('Nope')).toBeNull()
  })
})
