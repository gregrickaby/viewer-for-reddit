// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CommentSkeleton } from '@/components/design/comments/comment-skeleton'

afterEach(cleanup)

function placeholdersOf(container: HTMLElement) {
  const root = container.firstElementChild as HTMLElement
  return [...root.children].filter((child) => child.getAttribute('aria-hidden') === 'true')
}

describe('comment skeleton', () => {
  it('marks the thread busy, names what is loading, and hides three placeholders', () => {
    const { container } = render(<CommentSkeleton />)
    const root = container.firstElementChild as HTMLElement
    expect(root.getAttribute('aria-busy')).toBe('true')
    const label = screen.getByText('Loading comments…')
    expect(label.className).toContain('visually-hidden')
    const placeholders = placeholdersOf(container)
    expect(placeholders).toHaveLength(3)
    for (const placeholder of placeholders) {
      expect(placeholder.getAttribute('aria-hidden')).toBe('true')
      expect(placeholder.querySelectorAll('[class*="shape"]').length).toBeGreaterThan(0)
    }
  })

  it('draws one reply under the second comment, with the same shapes', () => {
    const { container } = render(<CommentSkeleton />)
    const placeholders = placeholdersOf(container)
    expect(placeholders[0]!.querySelector('[class*="reply"]')).toBeNull()
    const reply = placeholders[1]!.querySelector<HTMLElement>('[class*="reply"]')!
    expect(reply).toBeTruthy()
    expect(reply.getAttribute('aria-hidden')).toBe('true')
    expect(placeholders[0]!.querySelectorAll('[class*="shape"]')).toHaveLength(7)
    expect(placeholders[1]!.querySelectorAll('[class*="shape"]')).toHaveLength(14)
  })

  it('takes the number of top-level placeholders from count', () => {
    const { container } = render(<CommentSkeleton count={5} />)
    expect(placeholdersOf(container)).toHaveLength(5)
  })
})
