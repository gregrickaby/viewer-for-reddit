// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

const START = Date.UTC(2026, 11, 15, 1, 18)
vi.useFakeTimers()
vi.setSystemTime(START)

// The shared timer counts from when the module loads, so it loads after the clock is faked.
const { CHUNK, LiveTime, TICK_MS } = await import('@/components/islands/live-time')

const utc = START / 1000

function pass(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function hide(hidden: boolean) {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
}

const times = () => [...document.querySelectorAll('time')].map((time) => time.textContent)

afterEach(cleanup)
afterAll(() => {
  vi.useRealTimers()
})

describe('a live timestamp', () => {
  it('has the exact time for machines and on hover, beside the short age', () => {
    render(<LiveTime now={START} utc={utc} />)
    const time = screen.getByText('now')
    expect(time.getAttribute('datetime')).toBe('2026-12-15T01:18:00.000Z')
    expect(time.getAttribute('title')).toBe('Dec 15, 2026, 1:18 AM UTC')
  })

  it('keeps counting from the render time', () => {
    render(<LiveTime now={START} utc={utc} />)
    pass(TICK_MS)
    expect(times()).toEqual(['now'])
    pass(TICK_MS)
    expect(times()).toEqual(['1m'])
    pass(TICK_MS * 2)
    expect(times()).toEqual(['2m'])
  })

  it('waits while the tab is hidden, then catches up when it shows again', () => {
    render(<LiveTime now={START} utc={utc} />)
    hide(true)
    pass(TICK_MS * 4)
    expect(times()).toEqual(['now'])
    hide(false)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(times()).toEqual(['2m'])
  })

  it('updates every timestamp on a page with more than one batch of them', () => {
    const count = CHUNK * 2 + 1
    render(
      <>
        {Array.from({ length: count }, (_, index) => (
          <LiveTime key={index} now={START} utc={utc} />
        ))}
      </>,
    )
    pass(TICK_MS * 2)
    pass(10)
    expect(times()).toEqual(Array.from({ length: count }, () => '1m'))
  })

  it('counts from its own mount after a spell with no timestamps on the page', () => {
    render(<LiveTime now={Date.now()} utc={Date.now() / 1000} />)
    cleanup()
    pass(TICK_MS * 20)
    render(<LiveTime now={Date.now()} utc={Date.now() / 1000} />)
    pass(TICK_MS)
    expect(times()).toEqual(['now'])
    pass(TICK_MS)
    expect(times()).toEqual(['1m'])
  })

  it('goes on counting after another timestamp leaves the page', () => {
    const both = (second: boolean) => (
      <>
        <LiveTime now={START} utc={utc} />
        {second ? <LiveTime now={START} utc={utc} /> : null}
      </>
    )
    const { rerender } = render(both(true))
    rerender(both(false))
    pass(TICK_MS * 2)
    expect(times()).toEqual(['1m'])
  })
})
