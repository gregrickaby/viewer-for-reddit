import { describe, expect, it, vi } from 'vitest'

// A plain list, since the calls a mock records are cleared before each test.
const asked = vi.hoisted((): object[] => [])
vi.mock('next/font/google', () => ({
  Reddit_Mono: (options: object) => {
    asked.push(options)
    return { variable: 'font-mono-var' }
  },
}))

await import('@/app/layout')

describe('the code font', () => {
  // Only code and keys use it, so a page without them shouldn't fetch it ahead of its styles.
  it('is not preloaded', () => {
    expect(asked).toEqual([expect.objectContaining({ preload: false })])
  })
})
