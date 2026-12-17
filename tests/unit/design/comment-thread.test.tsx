// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CommentThread } from '@/components/design/comment-thread'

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
