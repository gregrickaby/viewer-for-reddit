// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { FeedMore } from '@/components/design/feed/feed-more'

afterEach(cleanup)

describe('feed more', () => {
  it('keeps an empty live status area in the idle box', () => {
    render(<FeedMore state="idle" />)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    expect(status.querySelector('svg')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows a hidden loading message and a spinner while loading more', () => {
    render(<FeedMore state="loading" />)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('Loading more…')
    const message = status.querySelector('span')!
    expect(message.className).toContain('visually-hidden')
    expect(message.textContent).toBe('Loading more…')
    const spinner = status.querySelector('svg')!
    expect(spinner.getAttribute('aria-hidden')).toBe('true')
    expect(spinner.getAttribute('viewBox')).toBe('0 0 40 40')
    const circles = [...spinner.querySelectorAll('circle')]
    expect(circles).toHaveLength(2)
    for (const circle of circles) {
      expect(circle.getAttribute('r')).toBe('16')
      expect(circle.getAttribute('stroke-width')).toBe('8')
      expect(circle.getAttribute('fill')).toBe('none')
    }
    expect(circles[1]!.getAttribute('stroke-dasharray')).toBe('25 75')
  })

  it('says it could not load more and offers the action below it', () => {
    render(<FeedMore action={<button type="button">Try again</button>} state="error" />)
    expect(screen.getByRole('alert').textContent).toBe("Couldn't load more posts.")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('leaves the action out when none is given', () => {
    render(<FeedMore state="error" />)
    expect(screen.getByRole('alert').textContent).toBe("Couldn't load more posts.")
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('ends with one centered line and no status box', () => {
    const { container } = render(<FeedMore state="end" />)
    const end = screen.getByText("You've reached the end.")
    expect(end.tagName).toBe('P')
    expect(container.querySelectorAll('p')).toHaveLength(1)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
