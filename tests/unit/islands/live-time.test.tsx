// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'

const START = Date.UTC(2026, 11, 15, 1, 18)
vi.useFakeTimers()
vi.setSystemTime(START)

// The shared timer counts from when the module loads, so it loads after the clock is faked.
const { CHUNK, TICK_MS, useLiveNow } = await import('@/components/islands/live-time')
const { timeAgo } = await import('@/lib/format')

function LiveTime({ utc, now }: { utc: number; now: number }) {
  return <time>{timeAgo(utc, useLiveNow(now))}</time>
}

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

describe('useLiveNow', () => {
  it('keeps counting from the render time', () => {
    render(<LiveTime now={START} utc={utc} />)
    pass(TICK_MS)
    expect(times()).toEqual(['just now'])
    pass(TICK_MS)
    expect(times()).toEqual(['1 min. ago'])
    pass(TICK_MS * 2)
    expect(times()).toEqual(['2 min. ago'])
  })

  it('waits while the tab is hidden, then catches up when it shows again', () => {
    // `useLiveNow` remembers when each `now` was first drawn, so each test needs its own.
    render(<LiveTime now={START + 1} utc={utc} />)
    hide(true)
    pass(TICK_MS * 4)
    expect(times()).toEqual(['just now'])
    hide(false)
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(times()).toEqual(['2 min. ago'])
  })

  it('updates every timestamp on a page with more than one batch of them', () => {
    const count = CHUNK * 2 + 1
    render(
      <>
        {Array.from({ length: count }, (_, index) => (
          <LiveTime key={index} now={START + 2} utc={utc} />
        ))}
      </>,
    )
    pass(TICK_MS * 2)
    pass(10)
    expect(times()).toEqual(Array.from({ length: count }, () => '1 min. ago'))
  })

  it('counts from its own mount after a spell with no timestamps on the page', () => {
    render(<LiveTime now={Date.now()} utc={Date.now() / 1000} />)
    cleanup()
    pass(TICK_MS * 20)
    render(<LiveTime now={Date.now()} utc={Date.now() / 1000} />)
    pass(TICK_MS)
    expect(times()).toEqual(['just now'])
    pass(TICK_MS)
    expect(times()).toEqual(['1 min. ago'])
  })

  it('goes on counting after another timestamp leaves the page', () => {
    const both = (second: boolean) => (
      <>
        <LiveTime now={START + 3} utc={utc} />
        {second ? <LiveTime now={START + 3} utc={utc} /> : null}
      </>
    )
    const { rerender } = render(both(true))
    rerender(both(false))
    pass(TICK_MS * 2)
    expect(times()).toEqual(['1 min. ago'])
  })
})
