// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { dismissAll, getSnapshot, toast } from '@/lib/browser/toasts'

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

  it('keeps holding a toast the pointer is still over when focus leaves it', () => {
    render(<Toaster />)
    act(() => {
      toast({ message: 'Saved', tone: 'success' })
    })
    const close = screen.getByRole('button', { name: 'Close notification' })
    const box = close.parentElement!
    vi.spyOn(box, 'matches').mockImplementation((selector) => selector === ':hover')
    fireEvent.focus(close)
    fireEvent.blur(close)
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(screen.getByText('Saved')).toBeTruthy()
    fireEvent.mouseLeave(box)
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

  it('names the region, so a screen reader user can find the toasts', () => {
    render(<Toaster />)
    const region = screen.getByRole('region', { name: 'Notifications' })
    expect(region.contains(statusRegion())).toBe(true)
    expect(region.contains(alertRegion())).toBe(true)
  })

  it('stays paused when the pointer leaves a toast that still has focus', () => {
    render(<Toaster />)
    act(() => {
      toast({ message: 'Nope', tone: 'error' })
    })
    const item = screen.getByText('Nope').closest<HTMLElement>('[data-tone]')!
    act(() => screen.getByRole('button', { name: 'Close notification' }).focus())
    fireEvent.mouseEnter(item)
    fireEvent.mouseLeave(item)
    act(() => {
      vi.advanceTimersByTime(20_000)
    })
    expect(screen.getByText('Nope')).toBeTruthy()
  })

  /** A button outside the toasts that has focus, then two toasts, with the first one's Close focused. */
  function focusFirstToast(keyboard: boolean) {
    render(
      <>
        <button type="button">Save</button>
        <Toaster />
      </>,
    )
    act(() => {
      toast({ message: 'Saved', tone: 'success' })
      toast({ message: 'Nope', tone: 'error' })
    })
    act(() => screen.getByRole('button', { name: 'Save' }).focus())
    const [first, second] = screen.getAllByRole('button', { name: 'Close notification' })
    for (const button of [first!, second!]) {
      const matches = button.matches.bind(button)
      vi.spyOn(button, 'matches').mockImplementation((selector) =>
        selector === ':focus-visible' ? keyboard : matches(selector),
      )
    }
    act(() => first!.focus())
    return { first: first!, second: second! }
  }

  it('still goes back there after the window was left and returned to', () => {
    const { first, second } = focusFirstToast(true)
    // Coming back to the window focuses the button again, from nowhere.
    act(() => void fireEvent.focus(first, { relatedTarget: null }))
    act(() => void fireEvent.click(first))
    act(() => void fireEvent.click(second))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save' }))
  })

  it('moves keyboard focus to the next toast, then back to where it was, as each is closed', () => {
    const { first, second } = focusFirstToast(true)
    act(() => {
      fireEvent.click(first)
    })
    expect(document.activeElement).toBe(second)
    act(() => {
      fireEvent.click(second)
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save' }))
  })

  it('scrolls back to where focus was, but not for the next toast in the fixed region', () => {
    const { first, second } = focusFirstToast(true)
    const toNext = vi.spyOn(second, 'focus')
    const toPage = vi.spyOn(screen.getByRole('button', { name: 'Save' }), 'focus')
    act(() => {
      fireEvent.click(first)
    })
    expect(toNext).toHaveBeenCalledWith({ preventScroll: true })
    act(() => {
      fireEvent.click(second)
    })
    expect(toPage.mock.calls[0]).toEqual([])
  })

  it('leaves the other toasts running when one is closed with a pointer', () => {
    const { first, second } = focusFirstToast(false)
    act(() => {
      fireEvent.click(first)
    })
    expect(document.activeElement).not.toBe(second)
    act(() => {
      vi.advanceTimersByTime(8000)
    })
    expect(screen.queryByText('Nope')).toBeNull()
  })
})
