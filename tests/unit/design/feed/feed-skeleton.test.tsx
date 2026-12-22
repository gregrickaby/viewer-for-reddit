// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { FeedSkeleton } from '@/components/design/feed/feed-skeleton'

afterEach(cleanup)

describe('feed skeleton', () => {
  it('marks the feed busy, names what is loading, and hides three placeholders', () => {
    const { container } = render(<FeedSkeleton />)
    const root = container.firstElementChild as HTMLElement
    expect(root.getAttribute('aria-busy')).toBe('true')
    const label = screen.getByText('Loading posts…')
    expect(label.className).toContain('visually-hidden')
    const placeholders = [...container.querySelectorAll('[aria-hidden="true"]')]
    expect(placeholders).toHaveLength(3)
    for (const placeholder of placeholders) {
      expect(placeholder.className).toContain('card')
      expect(placeholder.querySelectorAll('[class*="shape"]')).toHaveLength(8)
    }
  })

  it('draws a compact placeholder with its community line, picture, title and two action bars', () => {
    const { container } = render(<FeedSkeleton view="compact" />)
    const placeholders = [...container.querySelectorAll('[aria-hidden="true"]')]
    expect(placeholders).toHaveLength(3)
    for (const placeholder of placeholders) {
      expect(placeholder.className).toContain('compact')
      expect(placeholder.querySelectorAll('[class*="shape"]')).toHaveLength(6)
      expect(placeholder.querySelector('[class*="picture"]')).toBeTruthy()
    }
  })
})
