// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PostCard } from '@/components/design/post/post-card'

afterEach(cleanup)

const base = {
  commentCount: '84',
  commentLabel: '84 comments',
  dateTime: '2026-12-15T12:00:00.000Z',
  href: '/r/reactjs/comments/abc/a_title',
  more: <button type="button">More</button>,
  postId: 'abc',
  save: <button type="button">Save</button>,
  share: <button type="button">Share</button>,
  time: '3 hr. ago',
  title: 'A title',
  vote: <button type="button">Vote</button>,
}

function header() {
  return within(screen.getByRole('banner'))
}

describe('post card author byline', () => {
  it('links u/name to the profile in place of the community', () => {
    render(
      <PostCard
        {...base}
        author={{ href: '/user/fernfan', interestFor: 'card-1', name: 'fernfan' }}
        kind="text"
      />,
    )
    const link = header().getByRole('link', { name: 'u/fernfan' })
    expect(link.getAttribute('href')).toBe('/user/fernfan')
    expect(link.getAttribute('interestfor')).toBe('card-1')
    expect(screen.queryByText(/^r\//)).toBeNull()
    expect(header().getByText('3 hr. ago')).toBeTruthy()
  })

  it('shows the picture when there is one and the person icon when there is not', () => {
    const { container, unmount } = render(
      <PostCard
        {...base}
        author={{ href: '/user/a', name: 'a', src: 'https://example.com/a.png' }}
        kind="text"
      />,
    )
    expect(container.querySelector('header img')?.getAttribute('width')).toBe('24')
    unmount()
    const bare = render(<PostCard {...base} author={{ href: '/user/a', name: 'a' }} kind="text" />)
    expect(bare.container.querySelector('header img')).toBeNull()
    expect(bare.container.querySelector('header svg')).not.toBeNull()
  })

  it('writes a deleted author as plain text, not a link', () => {
    render(<PostCard {...base} author={{ href: null, name: '[deleted]' }} kind="text" />)
    expect(header().getByText('u/[deleted]')).toBeTruthy()
    expect(header().queryByRole('link')).toBeNull()
  })

  it('keeps the community link when there is no author', () => {
    render(<PostCard {...base} community={{ href: '/r/reactjs', name: 'reactjs' }} kind="text" />)
    expect(header().getByRole('link', { name: 'r/reactjs' })).toBeTruthy()
    expect(screen.queryByText(/^u\//)).toBeNull()
  })
})
