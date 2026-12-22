import { describe, expect, it, vi } from 'vitest'

import { createListeners } from '@/lib/browser/listeners'

describe('createListeners', () => {
  it('calls every listener until it is removed', () => {
    const listeners = createListeners()
    const first = vi.fn()
    const second = vi.fn()
    const remove = listeners.subscribe(first)
    listeners.subscribe(second)

    listeners.notify()
    remove()
    listeners.notify()

    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(2)
  })
})
