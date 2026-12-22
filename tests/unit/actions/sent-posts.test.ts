import { describe, expect, it, vi } from 'vitest'

import { forgetSentPosts, sendOnce } from '@/lib/actions/sent-posts'

describe('sendOnce', () => {
  it('forgets only the writer named, and an old send never clears a newer one', async () => {
    vi.useFakeTimers()
    const send = vi.fn(async () => 'sent')
    await sendOnce('spez', 'a', send)
    await sendOnce('other', 'a', send)
    forgetSentPosts('spez')
    await vi.advanceTimersByTimeAsync(30_000)
    await sendOnce('spez', 'a', send)
    await sendOnce('other', 'a', send)
    expect(send).toHaveBeenCalledTimes(3)
    // The first send's minute ends; the second still has half of its own.
    await vi.advanceTimersByTimeAsync(31_000)
    await sendOnce('spez', 'a', send)
    expect(send).toHaveBeenCalledTimes(3)
    vi.useRealTimers()
  })

  it('keeps a send that has not settled when a post is deleted', async () => {
    let finish: (value: string) => void = () => {}
    const send = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)))
    const first = sendOnce('spez', 'video', send)
    forgetSentPosts('spez')
    expect(sendOnce('spez', 'video', send)).toBe(first)
    expect(send).toHaveBeenCalledOnce()
    finish('sent')
    await first
    forgetSentPosts('spez')
    void sendOnce('spez', 'video', send)
    expect(send).toHaveBeenCalledTimes(2)
    finish('sent')
  })
})
