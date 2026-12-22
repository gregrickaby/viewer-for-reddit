import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  dismiss,
  dismissAll,
  getServerSnapshot,
  getSnapshot,
  pause,
  resume,
  subscribe,
  toast,
} from '@/lib/browser/toasts'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  dismissAll()
  vi.useRealTimers()
})

const messages = () => getSnapshot().map((item) => item.message)

describe('toasts', () => {
  it('adds a toast and dismisses it by id', () => {
    const id = toast({ message: 'Saved', tone: 'success' })
    expect(getSnapshot()).toEqual([{ id, message: 'Saved', tone: 'success' }])
    dismiss(id)
    expect(getSnapshot()).toEqual([])
  })

  it('ignores an unknown id', () => {
    const listener = vi.fn()
    const off = subscribe(listener)
    dismiss(9999)
    expect(listener).not.toHaveBeenCalled()
    off()
  })

  it('tells subscribers about changes until they unsubscribe', () => {
    const listener = vi.fn()
    const off = subscribe(listener)
    const id = toast({ message: 'One', tone: 'error' })
    dismiss(id)
    expect(listener).toHaveBeenCalledTimes(2)
    off()
    toast({ message: 'Two', tone: 'error' })
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('keeps the same snapshot until something changes', () => {
    toast({ message: 'One', tone: 'error' })
    expect(getSnapshot()).toBe(getSnapshot())
    expect(getServerSnapshot()).toEqual([])
  })

  it('keeps at most three, dropping the oldest', () => {
    for (const message of ['a', 'b', 'c', 'd']) toast({ message, tone: 'error' })
    expect(messages()).toEqual(['b', 'c', 'd'])
  })

  it('keeps the toast that has focus or hover, dropping the oldest of the rest', () => {
    const held = toast({ message: 'a', tone: 'error' })
    for (const message of ['b', 'c']) toast({ message, tone: 'error' })
    pause(held)
    toast({ message: 'd', tone: 'error' })
    expect(messages()).toEqual(['a', 'c', 'd'])
  })

  it('keeps the new toast when every older one is held', () => {
    for (const message of ['a', 'b', 'c']) pause(toast({ message, tone: 'error' }))
    toast({ message: 'd', tone: 'error' })
    expect(messages()).toEqual(['b', 'c', 'd'])
  })

  it('expires success after 5s and errors after 8s', () => {
    toast({ message: 'ok', tone: 'success' })
    toast({ message: 'bad', tone: 'error' })
    vi.advanceTimersByTime(4999)
    expect(messages()).toEqual(['ok', 'bad'])
    vi.advanceTimersByTime(1)
    expect(messages()).toEqual(['bad'])
    vi.advanceTimersByTime(3000)
    expect(messages()).toEqual([])
  })

  it('restarts the timer on a duplicate instead of stacking', () => {
    const first = toast({ message: 'Saved', tone: 'success' })
    vi.advanceTimersByTime(4000)
    const second = toast({ message: 'Saved', tone: 'success' })
    expect(second).toBe(first)
    expect(messages()).toEqual(['Saved'])
    vi.advanceTimersByTime(4000)
    expect(messages()).toEqual(['Saved'])
    vi.advanceTimersByTime(1000)
    expect(messages()).toEqual([])
  })

  it('moves a duplicate to the newest slot and notifies', () => {
    toast({ message: 'Saved', tone: 'success' })
    toast({ message: 'Copied as Markdown', tone: 'success' })
    const listener = vi.fn()
    const unsubscribe = subscribe(listener)
    toast({ message: 'Saved', tone: 'success' })
    unsubscribe()
    expect(messages()).toEqual(['Copied as Markdown', 'Saved'])
    expect(listener).toHaveBeenCalledOnce()
  })

  it('does not treat the same text in another tone as a duplicate', () => {
    toast({ message: 'Hm', tone: 'success' })
    toast({ message: 'Hm', tone: 'error' })
    expect(getSnapshot()).toHaveLength(2)
  })

  it('pauses the timer and resumes with the time left', () => {
    const id = toast({ message: 'Saved', tone: 'success' })
    vi.advanceTimersByTime(3000)
    pause(id)
    pause(id)
    vi.advanceTimersByTime(60_000)
    expect(messages()).toEqual(['Saved'])
    resume(id)
    resume(id)
    vi.advanceTimersByTime(1999)
    expect(messages()).toEqual(['Saved'])
    vi.advanceTimersByTime(1)
    expect(messages()).toEqual([])
  })

  it('restarts a paused toast in full but leaves it paused', () => {
    const id = toast({ message: 'Saved', tone: 'success' })
    vi.advanceTimersByTime(3000)
    pause(id)
    toast({ message: 'Saved', tone: 'success' })
    vi.advanceTimersByTime(60_000)
    expect(messages()).toEqual(['Saved'])
    resume(id)
    vi.advanceTimersByTime(5000)
    expect(messages()).toEqual([])
  })

  it('ignores pause and resume for an unknown id', () => {
    pause(9999)
    resume(9999)
    expect(getSnapshot()).toEqual([])
  })

  it('clears every toast and timer', () => {
    toast({ message: 'a', tone: 'error' })
    toast({ message: 'b', tone: 'success' })
    dismissAll()
    expect(getSnapshot()).toEqual([])
    dismissAll()
    expect(vi.getTimerCount()).toBe(0)
  })
})
