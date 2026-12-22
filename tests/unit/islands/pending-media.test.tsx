// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const pollPostMedia = vi.fn()
const pollThreadLive = vi.fn()
vi.mock('@/app/actions/thread-live', () => ({ pollPostMedia, pollThreadLive }))
vi.mock('@/components/islands/post-open', () => ({ useUnderPost: () => false }))

const { PendingMedia } = await import('@/components/islands/pending-media')
const { LiveThread } = await import('@/components/islands/live-thread')

const waiting = { ok: true, data: { node: null, pending: true } }
const ready = { ok: true, data: { node: <p>The player</p>, pending: false } }
const MESSAGE = 'Reddit is processing the video.'

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const show = () => render(<PendingMedia id="abc123" kind="video" />)

beforeEach(() => {
  vi.useFakeTimers()
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  pollPostMedia.mockReset()
  pollThreadLive.mockReset()
})

describe('PendingMedia', () => {
  it('says the post is processing, and swaps in the media once it is ready', async () => {
    pollPostMedia.mockResolvedValueOnce(waiting).mockResolvedValue(ready)
    show()
    expect(screen.getByText(MESSAGE)).toBeTruthy()
    await tick(4_999)
    expect(pollPostMedia).not.toHaveBeenCalled()
    await tick(1)
    expect(pollPostMedia).toHaveBeenCalledWith({ id: 'abc123' })
    await tick(5_000)
    expect(screen.getByText('The player')).toBeTruthy()
    expect(screen.queryByText(MESSAGE)).toBeNull()
    await tick(600_000)
    expect(pollPostMedia).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['not ready', () => pollPostMedia.mockResolvedValue(waiting), 10],
    ['unreachable', () => pollPostMedia.mockRejectedValue(new Error('down')), 5],
  ])('stops asking while %s, and says nothing more', async (_, answer, calls) => {
    answer()
    const view = show()
    for (let step = 0; step < 40; step++) await tick(10_000)
    expect(pollPostMedia).toHaveBeenCalledTimes(calls)
    expect(view.container.innerHTML).toBe('')
  })

  it('stops at once when the server says it is no longer processing', async () => {
    pollPostMedia.mockResolvedValue({ ok: true, data: { node: null, pending: false } })
    const view = show()
    await tick(60_000)
    expect(pollPostMedia).toHaveBeenCalledTimes(1)
    expect(view.container.innerHTML).toBe('')
  })

  it.each([
    ['SIGNED_OUT', 1],
    ['UNKNOWN', 5],
  ])('stops asking after a %s answer', async (code, calls) => {
    pollPostMedia.mockResolvedValue({ ok: false, error: { code, message: 'No' } })
    const view = show()
    for (let step = 0; step < 40; step++) await tick(10_000)
    expect(pollPostMedia).toHaveBeenCalledTimes(calls)
    expect(view.container.innerHTML).toBe('')
  })

  it('stops after the last try even when that one fails', async () => {
    pollPostMedia.mockResolvedValue(waiting)
    const view = show()
    for (let call = 1; call < 10; call++) await tick(30_000)
    pollPostMedia.mockRejectedValue(new Error('down'))
    for (let step = 0; step < 40; step++) await tick(30_000)
    expect(view.container.innerHTML).toBe('')
  })

  it("stops with a watched thread's polls after ten tries without the media", async () => {
    pollThreadLive.mockResolvedValue({
      ok: true,
      data: {
        items: [],
        cursor: { since: 1, seen: [] },
        bodyHash: 'h',
        body: null,
        numComments: 0,
        media: waiting.data,
      },
    })
    render(
      <LiveThread awaitsMedia bodyHash="h" cursor={{ since: 1, seen: [] }} id="abc123">
        <PendingMedia id="abc123" kind="video" />
      </LiveThread>,
    )
    for (let step = 0; step < 15; step++) await tick(60_000)
    expect(screen.queryByText(MESSAGE)).toBeNull()
    const asked = pollThreadLive.mock.calls.filter(([request]) => request.media)
    expect(asked).toHaveLength(10)
    expect(pollPostMedia).not.toHaveBeenCalled()
  })

  it("takes the media from a watched thread's polls, with no call of its own", async () => {
    pollThreadLive.mockResolvedValue({
      ok: true,
      data: {
        items: [],
        cursor: { since: 1, seen: [] },
        bodyHash: 'h',
        body: null,
        numComments: 0,
        media: ready.data,
      },
    })
    render(
      <LiveThread awaitsMedia bodyHash="h" cursor={{ since: 1, seen: [] }} id="abc123">
        <PendingMedia id="abc123" kind="video" />
      </LiveThread>,
    )
    await tick(15_000)
    expect(pollThreadLive).toHaveBeenCalledWith(expect.objectContaining({ media: true }))
    expect(screen.getByText('The player')).toBeTruthy()
    await tick(60_000)
    expect(pollPostMedia).not.toHaveBeenCalled()
    expect(pollThreadLive).toHaveBeenLastCalledWith(expect.not.objectContaining({ media: true }))
  })
})
