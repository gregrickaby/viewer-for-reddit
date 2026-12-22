// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CommentMore } from '@/components/design/comments/comment-more'

afterEach(cleanup)

describe('comment more', () => {
  it('renders a link to the rest of the thread', () => {
    const { container } = render(
      <CommentMore href="/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern" />,
    )
    const link = container.querySelector('a')
    expect(link).not.toBeNull()
    expect(link?.getAttribute('href')).toBe(
      '/r/PlantClinic/comments/abc123/repotting_a_rootbound_fern',
    )
  })

  it('shows a single hidden reply', () => {
    const { container } = render(<CommentMore count={1} href="/more" />)
    expect(container.querySelector('a')?.textContent).toBe('1 more reply')
  })

  it('shows several hidden replies', () => {
    const { container } = render(<CommentMore count={4} href="/more" />)
    expect(container.querySelector('a')?.textContent).toBe('4 more replies')
  })

  it('offers the rest of the thread when the count is zero', () => {
    const { container } = render(<CommentMore count={0} href="/more" />)
    expect(container.querySelector('a')?.textContent).toBe('Continue this thread')
  })

  it('offers the rest of the thread when there is no count', () => {
    const { container } = render(<CommentMore href="/more" />)
    expect(container.querySelector('a')?.textContent).toBe('Continue this thread')
  })

  it('marks the link busy while replies load', () => {
    const { container } = render(<CommentMore count={4} href="/more" pending />)
    const link = container.querySelector('a')
    expect(link).not.toBeNull()
    expect(link?.getAttribute('href')).toBe('/more')
    expect(link?.textContent).toBe('Loading replies...')
    expect(link?.getAttribute('aria-busy')).toBe('true')
    expect(link?.hasAttribute('data-pending')).toBe(true)
  })

  it('leaves the busy attributes off when replies are not loading', () => {
    const { container } = render(<CommentMore count={4} href="/more" />)
    const link = container.querySelector('a')
    expect(link?.hasAttribute('aria-busy')).toBe(false)
    expect(link?.hasAttribute('data-pending')).toBe(false)
  })

  it('hides the icon from screen readers', () => {
    const { container } = render(<CommentMore count={4} href="/more" />)
    const icon = container.querySelector('a svg')
    expect(icon).not.toBeNull()
    expect(icon?.getAttribute('aria-hidden')).toBe('true')
  })

  it('marks the link so a reply list can place its curve', () => {
    const { container } = render(<CommentMore href="/more" />)
    expect(container.querySelector('a')?.hasAttribute('data-comment-more')).toBe(true)
  })
})
