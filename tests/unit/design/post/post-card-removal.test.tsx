// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PostCard } from '@/components/design/post/post-card'
import type { PostView } from '@/lib/view-models'

afterEach(cleanup)

const base = {
  commentCount: '84',
  commentLabel: '84 comments',
  community: { href: '/r/PlantClinic', name: 'PlantClinic' },
  dateTime: '2026-12-15T12:00:00.000Z',
  href: '/r/PlantClinic/comments/abc/repotting_a_rootbound_fern',
  more: <button type="button">More</button>,
  postId: 'abc',
  save: <button type="button">Save</button>,
  share: <button type="button">Share</button>,
  time: '3 hr. ago',
  title: 'Repotting a rootbound fern',
  vote: <button type="button">Vote</button>,
  flair: {
    backgroundColor: null,
    parts: [{ kind: 'text' as const, text: 'Question' }],
    textColor: 'light' as const,
  },
  nsfw: true,
  spoiler: true,
  gate: true,
}

const KINDS = {
  text: { kind: 'text', preview: 'Preview words for the fern.' },
  image: {
    kind: 'image',
    image: { src: '/fern.jpg', alt: 'A fern', width: 400, height: 300, blurred: '/fern-b.jpg' },
  },
  video: {
    kind: 'video',
    video: {
      width: 400,
      height: 300,
      player: <div data-testid="player" />,
      blurred: '/clip-b.jpg',
    },
  },
  link: {
    kind: 'link',
    url: 'https://example.com/fern',
    thumbnail: '/thumb.jpg',
    thumbnailBlurred: '/thumb-b.jpg',
  },
} as const

const GONE = [
  'Preview words',
  'fern.jpg',
  'fern-b.jpg',
  'clip-b.jpg',
  'thumb.jpg',
  'thumb-b.jpg',
  'example.com',
  'data-testid="player"',
  '<details',
  '<summary',
  'View ',
]

describe('post card removal', () => {
  it('takes the post view model removal value as it is', () => {
    const values: PostView['removal'][] = ['removed', 'deleted', null]
    for (const removal of values) {
      const { unmount } = render(<PostCard {...base} {...KINDS.text} removal={removal} />)
      expect(screen.queryByText(/^Post (removed|deleted)$/) !== null).toBe(removal !== null)
      unmount()
    }
  })

  for (const [name, content] of Object.entries(KINDS)) {
    for (const [removal, text] of [
      ['deleted', 'Post deleted'],
      ['removed', 'Post removed'],
    ] as const) {
      it(`replaces a ${name} post's content with "${text}", leaving the rest`, () => {
        const { container } = render(<PostCard {...base} {...content} removal={removal} />)
        expect(screen.getByText(text).tagName).toBe('P')
        const icon = screen.getByText(text).querySelector('svg')!
        expect(icon.getAttribute('aria-hidden')).toBe('true')
        expect(icon.nextSibling?.textContent).toBe(text)
        for (const gone of GONE) expect(container.innerHTML).not.toContain(gone)
        expect(container.querySelectorAll('img')).toHaveLength(0)
        expect(screen.getByRole('heading', { name: base.title })).toBeTruthy()
        expect(screen.getByText('Question')).toBeTruthy()
        expect(screen.getByText('NSFW')).toBeTruthy()
        expect(screen.getByText('Spoiler')).toBeTruthy()
        expect(screen.getByRole('link', { name: '84 comments' })).toBeTruthy()
        expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
      })
    }
  }

  it('puts the notice after the title and flair', () => {
    render(<PostCard {...base} {...KINDS.link} removal="removed" />)
    const notice = screen.getByText('Post removed')
    const flair = screen.getByText('Question')
    const title = screen.getByRole('heading', { name: base.title })
    expect(title.compareDocumentPosition(flair) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(flair.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('draws the content as before with null or no removal', () => {
    const { container, rerender } = render(<PostCard {...base} {...KINDS.link} />)
    const without = container.innerHTML
    expect(without).toContain('example.com')
    expect(without).not.toMatch(/Post (removed|deleted)/)
    rerender(<PostCard {...base} {...KINDS.link} removal={null} />)
    expect(container.innerHTML).toBe(without)
    rerender(<PostCard {...base} {...KINDS.text} />)
    expect(screen.getByText('Preview words for the fern.')).toBeTruthy()
  })
})
