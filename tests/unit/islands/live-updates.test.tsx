// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const pollLive = vi.fn()
const loadOlderLive = vi.fn()
vi.mock('@/app/actions/live', () => ({ pollLive, loadOlderLive }))

const { LiveUpdates, MAX_LIVE_UPDATES, capBatches } =
  await import('@/components/islands/live-updates')

const FIRST = 'LiveUpdate_362ac036-b5eb-11f1-946d-ceb77989b019'
const SECOND = 'LiveUpdate_6603ce62-b094-11f1-94e4-7ec5abe59ad0'

let hidden = false

const poll = (text: string, newest: string | null = SECOND, event: unknown = null) => ({
  ok: true,
  data: { items: <li>{text}</li>, count: text ? 1 : 0, newest, event },
})

function feed(
  props: Partial<Parameters<typeof LiveUpdates>[0]> = {},
  children: ReactNode = <li>first</li>,
) {
  return render(
    <LiveUpdates
      empty={false}
      id="abc1234567"
      live
      newest={FIRST}
      older={null}
      viewers={4}
      {...props}
    >
      {children}
    </LiveUpdates>,
  )
}

/** Advances past one poll interval and lets the action's promise settle. */
const tick = (ms = 15_000) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  hidden = false
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  pollLive.mockReset()
  loadOlderLive.mockReset()
})

describe('LiveUpdates polling', () => {
  it('shows the first page and the viewer count, and does not poll before the interval', () => {
    feed()
    expect(screen.getByText('first')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('Live')
    expect(screen.getByText('· 4 viewers')).toBeTruthy()
    expect(pollLive).not.toHaveBeenCalled()
  })

  it('puts new updates above the first page and polls from the newest cursor', async () => {
    pollLive.mockResolvedValueOnce(poll('second')).mockResolvedValue(poll('', null))
    feed()
    await tick()
    expect(pollLive).toHaveBeenCalledWith({ id: 'abc1234567', before: FIRST, meta: false })
    const items = screen.getAllByRole('listitem').map((item) => item.textContent)
    expect(items).toEqual(['second', 'first'])

    await tick()
    expect(pollLive).toHaveBeenLastCalledWith({ id: 'abc1234567', before: SECOND, meta: false })
  })

  it('holds new updates behind a button while the reader is down the page', async () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    pollLive.mockResolvedValue(poll('second'))
    feed()
    await tick()
    expect(screen.queryByText('second')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Show 1 new update' }))
    expect(screen.getByText('second')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /new update/ })).toBeNull()
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
  })

  it('moves focus to the first new update when the reader shows held updates', async () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
    vi.stubGlobal('scrollTo', vi.fn())
    pollLive.mockResolvedValue(poll('second'))
    feed()
    await tick()

    fireEvent.click(screen.getByRole('button', { name: 'Show 1 new update' }))
    expect(document.activeElement?.textContent).toBe('second')
  })

  it('announces held updates through a live region that is always present', async () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
    pollLive.mockResolvedValue(poll('second'))
    const { container } = feed()
    const region = container.querySelector('[aria-live="polite"]:not([role="status"])')
    expect(region).not.toBeNull()
    expect(region?.textContent).toBe('')

    await tick()
    expect(region?.isConnected).toBe(true)
    expect(region?.textContent).toBe('1 new update waiting')
  })

  it('shows held updates on their own once the reader is back at the top', async () => {
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
    pollLive.mockResolvedValueOnce(poll('held')).mockResolvedValueOnce(poll('fresh', 'x'))
    feed()
    await tick()
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 })
    await tick()
    expect(screen.getByText('held')).toBeTruthy()
    expect(screen.getByText('fresh')).toBeTruthy()
  })

  it('re-reads the thread every fourth poll and stops when it has ended', async () => {
    pollLive.mockResolvedValue(poll('', null))
    feed()
    // Quiet polls slow down, so the first three land at 15s, 45s, and 105s.
    await tick(105_000)
    expect(pollLive.mock.calls.map(([arg]) => arg.meta)).toEqual([false, false, false])

    pollLive.mockResolvedValueOnce(poll('', null, { live: false, viewers: null }))
    await tick(60_000)
    expect(pollLive.mock.calls.at(-1)![0].meta).toBe(true)
    expect(screen.getByText('This live thread has ended.')).toBeTruthy()

    const calls = pollLive.mock.calls.length
    await tick(120_000)
    expect(pollLive).toHaveBeenCalledTimes(calls)
  })

  it('slows down while nothing arrives, and speeds up again when something does', async () => {
    pollLive.mockResolvedValue(poll('', null))
    feed()
    await tick(15_000)
    expect(pollLive).toHaveBeenCalledTimes(1)
    await tick(29_000)
    expect(pollLive).toHaveBeenCalledTimes(1)
    await tick(1_000)
    expect(pollLive).toHaveBeenCalledTimes(2)
    await tick(60_000)
    expect(pollLive).toHaveBeenCalledTimes(3)
    // At the slowest pace: one a minute, not one every 15 seconds.
    await tick(60_000)
    expect(pollLive).toHaveBeenCalledTimes(4)

    pollLive.mockResolvedValueOnce(poll('news'))
    await tick(60_000)
    expect(screen.getByText('news')).toBeTruthy()
    pollLive.mockResolvedValue(poll('', null))
    await tick(15_000)
    expect(pollLive).toHaveBeenCalledTimes(6)
  })

  it('updates the viewer count from the thread', async () => {
    pollLive.mockResolvedValue(poll('', null, { live: true, viewers: 9 }))
    feed()
    await tick(165_000)
    expect(screen.getByText('· 9 viewers')).toBeTruthy()
  })

  it('backs off after a failure, recovers, and gives up after repeated failures', async () => {
    pollLive.mockResolvedValue({ ok: false, error: { code: 'RATE_LIMITED', message: 'slow' } })
    feed()
    await tick(15_000)
    expect(pollLive).toHaveBeenCalledTimes(1)
    await tick(15_000)
    expect(pollLive).toHaveBeenCalledTimes(1)
    await tick(15_000)
    expect(pollLive).toHaveBeenCalledTimes(2)

    await tick(600_000)
    expect(pollLive).toHaveBeenCalledTimes(5)
    expect(screen.getByRole('status').textContent).toContain('Live updates stopped')
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull()
    await tick(600_000)
    expect(pollLive).toHaveBeenCalledTimes(5)
  })

  it('says Live again when polling succeeds after it gave up', async () => {
    pollLive.mockResolvedValue({ ok: false, error: { code: 'RATE_LIMITED', message: 'slow' } })
    feed()
    await tick(600_000)
    expect(screen.getByRole('status').textContent).toContain('Live updates stopped')

    pollLive.mockResolvedValue(poll('', null))
    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })
    expect(screen.getByRole('status').textContent).toBe('Live')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })

  it('treats a dropped connection like a failed poll, and keeps polling', async () => {
    pollLive
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(poll('', null))
    feed()
    await tick(15_000)
    expect(pollLive).toHaveBeenCalledTimes(1)
    await tick(30_000)
    expect(pollLive).toHaveBeenCalledTimes(2)
  })

  it('does not poll a tab that is hidden, and catches up when it is shown', async () => {
    pollLive.mockResolvedValue(poll('', null))
    hidden = true
    feed()
    await tick()
    expect(pollLive).not.toHaveBeenCalled()

    hidden = false
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(pollLive).toHaveBeenCalledTimes(1)
  })

  it('ignores a visibility change to hidden', async () => {
    feed()
    hidden = true
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(pollLive).not.toHaveBeenCalled()
  })

  it('does not poll a thread that has ended', async () => {
    feed({ live: false, viewers: null })
    await tick(60_000)
    expect(pollLive).not.toHaveBeenCalled()
    expect(screen.getByText('This live thread has ended.')).toBeTruthy()
  })

  it('stops polling when it unmounts', async () => {
    feed().unmount()
    await tick(60_000)
    expect(pollLive).not.toHaveBeenCalled()
  })
})

describe('LiveUpdates older updates', () => {
  it('appends the next page and ends when there is no more', async () => {
    loadOlderLive.mockResolvedValue({ ok: true, data: { items: <li>older</li>, after: null } })
    feed({ live: false, older: SECOND })
    fireEvent.click(screen.getByRole('button', { name: 'Load older updates' }))
    await act(async () => {})
    expect(loadOlderLive).toHaveBeenCalledWith({ id: 'abc1234567', after: SECOND })
    expect(screen.getByText('older')).toBeTruthy()
    // The marker sits where the older pages start, not around the whole list.
    const marker = document.querySelector('[data-later-page]')!
    expect(marker.nextElementSibling).toBe(screen.getByText('older'))
    expect(marker.parentElement!.firstElementChild).not.toBe(marker)
    expect(screen.queryByRole('button', { name: 'Load older updates' })).toBeNull()
    expect(screen.getByText("You've reached the end.")).toBeTruthy()
  })

  it('says so when a page fails, and lets the reader try again', async () => {
    loadOlderLive.mockResolvedValueOnce({ ok: false, error: { code: 'REDDIT', message: 'no' } })
    feed({ live: false, older: SECOND })
    fireEvent.click(screen.getByRole('button', { name: 'Load older updates' }))
    await act(async () => {})
    expect(screen.getByRole('alert').textContent).toContain("Couldn't load older updates")

    loadOlderLive.mockResolvedValueOnce({ ok: true, data: { items: <li>older</li>, after: null } })
    fireEvent.click(screen.getByRole('button', { name: 'Load older updates' }))
    await act(async () => {})
    expect(screen.getByText('older')).toBeTruthy()
  })

  it('says so when the connection drops, and lets the reader try again', async () => {
    loadOlderLive.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    feed({ live: false, older: SECOND })
    fireEvent.click(screen.getByRole('button', { name: 'Load older updates' }))
    await act(async () => {})
    expect(screen.getByRole('alert').textContent).toContain("Couldn't load older updates")
    expect(screen.getByRole('button', { name: 'Load older updates' })).toHaveProperty(
      'disabled',
      false,
    )
  })
})

describe('LiveUpdates cap', () => {
  const batch = (id: number, count: number) => ({ id, items: null, count, shown: true })

  it(`drops the oldest batches past ${MAX_LIVE_UPDATES} updates, but never the newest`, () => {
    expect(capBatches([batch(3, 150), batch(2, 50), batch(1, 1)]).map((each) => each.id)).toEqual([
      3, 2,
    ])
    expect(capBatches([batch(1, 500)]).map((each) => each.id)).toEqual([1])
  })

  it('says when older updates from this visit were removed', async () => {
    pollLive.mockResolvedValue({
      ok: true,
      data: { items: <li>batch</li>, count: MAX_LIVE_UPDATES, newest: SECOND, event: null },
    })
    feed()
    await tick()
    expect(screen.queryByText(/Older updates from this visit/)).toBeNull()
    await tick()
    expect(screen.getAllByText('batch')).toHaveLength(1)
    expect(
      screen.getByText(
        'Older updates from this visit were removed. Reload the page to see every update.',
      ),
    ).toBeTruthy()
  })
})

describe('LiveUpdates status', () => {
  it("pauses and resumes polling at the reader's say", async () => {
    pollLive.mockResolvedValue(poll('', null))
    feed()
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('status').textContent).toBe('Paused')
    expect(screen.getByText('· 4 viewers')).toBeTruthy()
    await tick(120_000)
    expect(pollLive).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(screen.getByRole('status').textContent).toBe('Live')
    await tick()
    expect(pollLive).toHaveBeenCalledTimes(1)
  })

  it('offers no pause on a thread that has ended', () => {
    feed({ live: false, viewers: null })
    expect(screen.queryByRole('button', { name: /Pause|Resume/ })).toBeNull()
    expect(screen.queryByText(/viewer/)).toBeNull()
  })

  it('says there are no updates yet, and shows the first one that arrives', async () => {
    pollLive.mockResolvedValueOnce(poll('first news'))
    feed({ empty: true, newest: null }, null)
    expect(screen.getByRole('heading', { name: 'No updates yet' })).toBeTruthy()
    await tick()
    expect(screen.queryByText('No updates yet')).toBeNull()
    expect(screen.getByText('first news')).toBeTruthy()
  })
})

describe('LiveUpdates with an ended session', () => {
  it('says to sign in again and stops asking, on a return too', async () => {
    const error = { code: 'SIGNED_OUT', message: 'Reddit needs you to sign in again.' }
    pollLive.mockResolvedValue({ ok: false, error })
    feed()
    await tick()
    expect(screen.getByRole('status').textContent).toBe(error.message)
    expect(screen.queryByRole('button', { name: /Pause|Resume/ })).toBeNull()
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
    })
    await tick(120_000)
    expect(pollLive).toHaveBeenCalledTimes(1)
  })
})

describe('LiveUpdates on a new first page', () => {
  it('drops what the polls added, which the new page already holds', async () => {
    pollLive.mockResolvedValueOnce(poll('second')).mockResolvedValue(poll('', null))
    const view = feed()
    await tick()
    view.rerender(
      <LiveUpdates empty={false} id="abc1234567" live newest={SECOND} older={null} viewers={4}>
        <li>second</li>
        <li>first</li>
      </LiveUpdates>,
    )
    expect(screen.getAllByText('second')).toHaveLength(1)
  })
})

describe('LiveUpdates refreshed while paused', () => {
  it('stays paused', () => {
    const view = feed()
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    view.rerender(
      <LiveUpdates empty={false} id="abc1234567" live newest={SECOND} older={null} viewers={4}>
        <li>second</li>
      </LiveUpdates>,
    )
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy()
  })
})

describe('LiveUpdates keyboard focus and motion', () => {
  it('keeps focus on the button while older updates load, then moves it to the first one', async () => {
    let answer: (value: unknown) => void = () => {}
    loadOlderLive.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    feed({ live: false, older: SECOND })
    const button = screen.getByRole('button', { name: 'Load older updates' })
    button.focus()
    fireEvent.click(button)
    fireEvent.click(button)
    expect(button.hasAttribute('disabled')).toBe(false)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(loadOlderLive).toHaveBeenCalledOnce()
    await act(async () => answer({ ok: true, data: { items: <li>older</li>, after: null } }))
    expect(document.activeElement).toBe(screen.getByText('older'))
  })

  it('jumps to new updates without smooth scrolling when the reader asks for less motion', async () => {
    const scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
    pollLive.mockResolvedValueOnce(poll('second')).mockResolvedValue(poll('', null))
    feed()
    await tick()
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 new update' }))
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
    vi.unstubAllGlobals()
  })
})
