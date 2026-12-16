// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Comment } from '@/components/design/comment'

afterEach(cleanup)

const base = {
  author: 'fernfan',
  authorHref: '/user/fernfan',
  body: <p>Mine did the same thing after a repot.</p>,
  dateTime: '2026-12-15T12:00:00.000Z',
  depth: 0,
  id: 'k3x9a',
  more: <button type="button">More</button>,
  permalink: '/r/PlantClinic/comments/abc/repotting_a_rootbound_fern/k3x9a',
  reply: <button type="button">Reply</button>,
  score: 128,
  share: <button type="button">Share</button>,
  time: '3 hr. ago',
  vote: <button type="button">Vote</button>,
}

function root(container: HTMLElement) {
  return container.firstElementChild as HTMLElement
}

describe('comment markup', () => {
  it('is an article with an id and data attributes built from its props', () => {
    const { container } = render(<Comment {...base} depth={2} />)
    const el = root(container)
    expect(el.tagName).toBe('ARTICLE')
    expect(el.getAttribute('id')).toBe('c-k3x9a')
    expect(el.getAttribute('data-comment-author')).toBe('fernfan')
    expect(el.getAttribute('data-comment-depth')).toBe('2')
    expect(el.getAttribute('data-comment-score')).toBe('128')
  })

  it('says the score is hidden, and keeps a negative score as it is', () => {
    const { container, rerender } = render(<Comment {...base} score="hidden" />)
    expect(root(container).getAttribute('data-comment-score')).toBe('hidden')
    rerender(<Comment {...base} score={-4} />)
    expect(root(container).getAttribute('data-comment-score')).toBe('-4')
  })

  it('links the name to the profile and the time to the comment', () => {
    render(<Comment {...base} />)
    expect(screen.getByRole('link', { name: 'fernfan' }).getAttribute('href')).toBe('/user/fernfan')
    const time = screen.getByText('3 hr. ago')
    expect(time.tagName).toBe('TIME')
    expect(time.getAttribute('datetime')).toBe(base.dateTime)
    expect(time.closest('a')?.getAttribute('href')).toBe(base.permalink)
  })

  it('shows a deleted account as plain text with no profile link', () => {
    render(<Comment {...base} author={null} authorHref={undefined} />)
    expect(screen.getByText('[deleted]')).toBeTruthy()
    expect(screen.queryByRole('link', { name: '[deleted]' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'fernfan' })).toBeNull()
  })

  it('leaves the author data attribute off when the account is gone', () => {
    const { container } = render(<Comment {...base} author={null} authorHref={undefined} />)
    expect(root(container).hasAttribute('data-comment-author')).toBe(false)
  })

  it('shows the OP mark only for the post author, after the name', () => {
    const { rerender } = render(<Comment {...base} />)
    expect(screen.queryByText('OP')).toBeNull()
    rerender(<Comment {...base} op />)
    const mark = screen.getByText('OP')
    const name = screen.getByRole('link', { name: 'fernfan' })
    expect(name.compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('names the moderator and admin marks as comments, not posts', () => {
    const { rerender } = render(<Comment {...base} distinguished="moderator" />)
    expect(
      screen.getByRole('img', { name: 'Comment distinguished by moderator' }).textContent,
    ).toBe('MOD')
    rerender(<Comment {...base} distinguished="admin" />)
    expect(screen.getByRole('img', { name: 'Comment distinguished by admin' }).textContent).toBe(
      'ADMIN',
    )
    rerender(<Comment {...base} distinguished={null} />)
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('draws flair in its own row, with its emoji named by code', () => {
    const { container } = render(
      <Comment
        {...base}
        flair={{
          backgroundColor: null,
          parts: [
            { kind: 'emoji', name: 'fern', src: '/fern.png' },
            { kind: 'text', text: ' Fern whisperer' },
          ],
          textColor: 'dark',
        }}
      />,
    )
    const flair = container.querySelector('[data-flair]')!
    expect(flair.textContent).toBe(' Fern whisperer')
    expect(flair.querySelector('img')?.getAttribute('alt')).toBe(':fern:')
  })

  it('keeps the flair outside the name row, so the row holds only the name, marks and time', () => {
    const { container } = render(
      <Comment
        {...base}
        flair={{
          backgroundColor: null,
          parts: [{ kind: 'text', text: 'Fern' }],
          textColor: 'dark',
        }}
        op
      />,
    )
    const flair = container.querySelector('[data-flair]')!
    const row = screen.getByRole('link', { name: 'fernfan' }).closest('p')!
    expect(row.contains(flair)).toBe(false)
    expect(row.parentElement).toBe(flair.parentElement)
    expect(row.nextElementSibling).toBe(flair)
  })

  it('has no flair row without flair', () => {
    const { container } = render(<Comment {...base} flair={null} />)
    expect(container.querySelector('[data-flair]')).toBeNull()
  })

  it('puts the body and the four actions in order: vote, reply, share, more', () => {
    const { container } = render(<Comment {...base} />)
    expect(within(root(container)).getByText('Mine did the same thing after a repot.')).toBeTruthy()
    const footer = within(container).getByRole('group', { name: 'Comment actions' })
    expect(
      within(footer)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Vote', 'Reply', 'Share', 'More'])
  })

  it('draws no avatar picture without one, and one with a source', () => {
    const { container, rerender } = render(<Comment {...base} />)
    expect(container.querySelector('img')).toBeNull()
    rerender(<Comment {...base} avatar="/fern.png" />)
    expect(container.querySelector('img')?.getAttribute('alt')).toBe('')
  })
})
