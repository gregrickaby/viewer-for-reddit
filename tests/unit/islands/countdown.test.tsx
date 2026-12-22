// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const { RateLimitedPanel } = await import('@/components/errors/rate-limited-panel')

const NOW = 1_800_000_000_000

/** A panel whose wait the server started `ago` milliseconds back. */
function panel(seconds: number, ago = 0) {
  return <RateLimitedPanel endsAt={Date.now() - ago + seconds * 1000} seconds={seconds} />
}

const button = () => screen.getByRole('button', { name: 'Try again' })
const text = () => document.body.textContent
const announced = () => screen.getByRole('status').textContent

async function pass(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

let test = 0
beforeEach(() => {
  vi.useFakeTimers()
  // Each test has its own time, so no two share a wait.
  test += 1
  vi.setSystemTime(NOW + test * 10_000_000)
})
afterEach(() => {
  cleanup()
  refresh.mockReset()
  vi.useRealTimers()
})

describe('a rate-limit wait', () => {
  it('counts down each second, down to one second', async () => {
    render(panel(106))
    expect(text()).toContain('Try again in 106 seconds.')
    await pass(1000)
    expect(text()).toContain('Try again in 105 seconds.')
    await pass(104_000)
    expect(text()).toContain('Try again in 1 second.')
  })

  it('shows minutes and seconds from two minutes, so it visibly moves', async () => {
    render(panel(185))
    expect(text()).toContain('Try again in 3 minutes 5 seconds.')
    await pass(4000)
    expect(text()).toContain('Try again in 3 minutes 1 second.')
    await pass(1000)
    expect(text()).toContain('Try again in 3 minutes.')
  })

  it('is right as soon as a throttled background tab wakes', async () => {
    render(panel(100))
    // The clock moves on with no timer firing.
    vi.setSystemTime(Date.now() + 60_000)
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(text()).toContain('Try again in 40 seconds.')
  })

  it('keeps Try again focusable but off until the wait ends', async () => {
    render(panel(3))
    button().focus()
    expect(button().getAttribute('aria-disabled')).toBe('true')
    expect(button().hasAttribute('disabled')).toBe(false)
    fireEvent.click(button())
    expect(refresh).not.toHaveBeenCalled()
    await pass(3000)
    expect(text()).toContain('You can try again now.')
    expect(button().getAttribute('aria-disabled')).toBeNull()
    expect(document.activeElement).toBe(button())
    expect(refresh).not.toHaveBeenCalled()
    fireEvent.click(button())
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('announces the end once, and no tick', async () => {
    render(panel(3))
    expect(screen.getByRole('alert').textContent).not.toMatch(/Try again in/)
    expect(announced()).toBe('')
    await pass(1000)
    expect(announced()).toBe('')
    await pass(2000)
    expect(announced()).toBe('You can try again now.')
  })

  it('does not start over on a page the router cache kept', () => {
    render(panel(90, 30_000))
    expect(text()).toContain('Try again in 60 seconds.')
  })

  it('never waits longer than the server said when the device clock is behind', async () => {
    const shown = <RateLimitedPanel endsAt={Date.now() + 3_600_000} seconds={5} />
    const first = render(shown)
    expect(text()).toContain('Try again in 5 seconds.')
    await pass(2000)
    expect(text()).toContain('Try again in 3 seconds.')
    first.unmount()
    render(shown)
    expect(text()).toContain('Try again in 3 seconds.')
  })

  it('runs one timer, cleared at zero and on unmount', async () => {
    const first = render(panel(2))
    expect(vi.getTimerCount()).toBe(1)
    await pass(2000)
    expect(vi.getTimerCount()).toBe(0)
    first.unmount()
    const second = render(panel(50))
    second.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('hydrates the server HTML without a warning, then catches up', async () => {
    const shown = panel(90)
    const host = document.createElement('div')
    host.innerHTML = renderToString(shown)
    document.body.append(host)
    expect(host.textContent).toContain('Try again in 90 seconds.')
    vi.setSystemTime(Date.now() + 10_000)
    const recovered = vi.fn()
    const error = vi.spyOn(console, 'error')
    const root = await act(async () => hydrateRoot(host, shown, { onRecoverableError: recovered }))
    expect(host.textContent).toContain('Try again in 80 seconds.')
    expect(recovered).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    act(() => root.unmount())
    host.remove()
    error.mockRestore()
  })
})
