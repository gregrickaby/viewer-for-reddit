// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import {
  CommunityHighlights,
  type CommunityHighlight,
} from '@/components/design/community/community-highlights'

afterEach(cleanup)

const item: CommunityHighlight = {
  author: { name: 'fernfan', src: 'https://example.com/a.png' },
  comments: 1,
  href: '/r/reactjs/comments/a1/title',
  id: 'a1',
  thumbnail: 'https://example.com/t.png',
  title: 'React 19.3',
  votes: 1204,
}

describe('community highlights', () => {
  it('draws nothing for an empty list', () => {
    const { container } = render(<CommunityHighlights items={[]} />)
    expect(container.innerHTML).toBe('')
  })

  it('names the row with an h2 and opens it by default', () => {
    const { container } = render(<CommunityHighlights items={[item]} />)
    expect(screen.getByRole('heading', { level: 2, name: 'Community highlights' })).toBeTruthy()
    expect(container.querySelector('details')?.open).toBe(true)
  })

  it('starts folded when asked', () => {
    const { container } = render(<CommunityHighlights folded items={[item]} />)
    expect(container.querySelector('details')?.open).toBe(false)
  })

  it('makes each card one link to the post, with the counts and the author as text', () => {
    render(<CommunityHighlights items={[item]} />)
    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(1)
    expect(links[0]!.getAttribute('href')).toBe(item.href)
    expect(screen.getByRole('heading', { level: 3, name: 'React 19.3' })).toBeTruthy()
    expect(links[0]!.textContent).toContain('1.2K votes')
    expect(links[0]!.textContent).toContain('1 comment')
    expect(links[0]!.textContent).not.toContain('1 comments')
    expect(screen.getByText('fernfan')).toBeTruthy()
  })

  it('shows the thumbnail and the author picture', () => {
    const { container } = render(<CommunityHighlights items={[item]} />)
    expect(container.querySelectorAll('img')).toHaveLength(2)
  })

  it('draws the person icon for an author with no picture', () => {
    const { container } = render(
      <CommunityHighlights items={[{ ...item, author: { name: 'fernfan' }, thumbnail: null }]} />,
    )
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('a svg')).not.toBeNull()
  })

  it('draws no thumbnail for a post without one', () => {
    const { container } = render(<CommunityHighlights items={[{ ...item, thumbnail: null }]} />)
    expect(container.querySelectorAll('img')).toHaveLength(1)
    expect(container.querySelector('img')?.getAttribute('src')).toContain('a.png')
  })

  it('hides the thumbnail of an NSFW or spoiler post', () => {
    for (const flag of [{ nsfw: true }, { spoiler: true }]) {
      const { container, unmount } = render(<CommunityHighlights items={[{ ...item, ...flag }]} />)
      expect(container.querySelector('img[src*="t.png"]')).toBeNull()
      unmount()
    }
  })

  it('shows only the comment count, with no dot before it, when the score is hidden', () => {
    const { container } = render(
      <CommunityHighlights items={[{ ...item, comments: 3, votes: undefined }]} />,
    )
    const counts = container.querySelector('[class*="counts"]')!
    expect(counts.textContent).toBe('3 comments')
    expect(container.textContent).not.toContain('vote')
  })
})
