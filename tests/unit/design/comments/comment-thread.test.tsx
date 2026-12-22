// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CommentThread, SingleThreadNotice } from '@/components/design/comments/comment-thread'

afterEach(cleanup)

describe('comment thread', () => {
  it('lists each top-level comment in its own list item', () => {
    const { container } = render(
      <CommentThread label="Comments">
        {[<p key="a">First</p>, <p key="b">Second</p>]}
      </CommentThread>,
    )
    const list = container.querySelector('ul')!
    expect(list.getAttribute('role')).toBe('list')
    expect(list.getAttribute('aria-label')).toBe('Comments')
    expect([...list.querySelectorAll(':scope > li')].map((li) => li.textContent)).toEqual([
      'First',
      'Second',
    ])
  })

  it('renders nothing when there are no comments', () => {
    const { container } = render(<CommentThread label="Comments">{[]}</CommentThread>)
    expect(container.querySelector('ul')).toBeNull()
  })
})

describe('single thread notice', () => {
  it('says so and links to all comments, as plain HTML', () => {
    const { container } = render(<SingleThreadNotice href="/r/PlantClinic/comments/abc/fern" />)
    const link = screen.getByRole('link', { name: 'View all comments' })
    expect(link.getAttribute('href')).toBe('/r/PlantClinic/comments/abc/fern')
    expect(container.textContent).toBe("You're viewing a single comment thread. View all comments")
    expect(container.querySelector('[role]')).toBeNull()
    expect(container.querySelector('button')).toBeNull()
  })
})
