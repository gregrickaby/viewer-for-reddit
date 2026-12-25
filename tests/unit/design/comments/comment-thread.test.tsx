// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Comment } from '@/components/design/comments/comment'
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

const base = {
  author: 'fernfan',
  authorHref: '/user/fernfan',
  body: <p>Mine did the same thing after a repot.</p>,
  dateTime: '2026-12-15T12:00:00.000Z',
  depth: 0,
  permalink: '/r/PlantClinic/comments/abc/fern/k3x9a',
  score: 1,
  time: '3 hr. ago',
}

function details(container: HTMLElement, id: string) {
  return container.querySelector<HTMLDetailsElement>(`#c-${id} > details`)!
}

function header(container: HTMLElement, id: string) {
  return container.querySelector<HTMLElement>(`#c-${id} > header`)!
}

function thread(...ids: string[]) {
  return (
    <CommentThread label="Comments">
      {ids.map((id) => (
        <Comment {...base} id={id} key={id} />
      ))}
    </CommentThread>
  )
}

describe('folding from the header', () => {
  it('folds on a click of the header and opens on the next', () => {
    const { container } = render(thread('a'))
    fireEvent.click(header(container, 'a'))
    expect(details(container, 'a').open).toBe(false)
    fireEvent.click(header(container, 'a'))
    expect(details(container, 'a').open).toBe(true)
  })

  it('folds from a mark inside the header', () => {
    const { container } = render(
      <CommentThread label="Comments">
        <Comment {...base} id="a" op />
      </CommentThread>,
    )
    fireEvent.click(screen.getByText('OP'))
    expect(details(container, 'a').open).toBe(false)
  })

  it('leaves the comment open on a click of the author, the time or a button', () => {
    const { container } = render(
      <CommentThread label="Comments">
        <Comment {...base} avatar={<button type="button">Show picture</button>} id="a" />
      </CommentThread>,
    )
    const controls = [
      screen.getByText('fernfan'),
      screen.getByText('3 hr. ago'),
      screen.getByRole('button', { name: 'Show picture' }),
    ]
    for (const control of controls) {
      fireEvent.click(control)
      expect(details(container, 'a').open).toBe(true)
    }
  })

  it('leaves the comment open on a click of its text', () => {
    const { container } = render(thread('a'))
    fireEvent.click(screen.getByText('Mine did the same thing after a repot.'))
    expect(details(container, 'a').open).toBe(true)
  })

  it('leaves the comment open when something else handled the click', () => {
    const { container } = render(thread('a'))
    header(container, 'a').addEventListener('click', (event) => event.preventDefault())
    fireEvent.click(header(container, 'a'))
    expect(details(container, 'a').open).toBe(true)
  })

  it('folds only the reply whose header was clicked', () => {
    const { container } = render(
      <CommentThread label="Comments">
        <Comment {...base} id="a" replies={<Comment {...base} depth={1} id="b" />} />
      </CommentThread>,
    )
    fireEvent.click(header(container, 'b'))
    expect(details(container, 'b').open).toBe(false)
    expect(details(container, 'a').open).toBe(true)
  })

  it('leaves the comment open when the click ends a text selection in the header', () => {
    const { container } = render(thread('a'))
    window.getSelection()!.selectAllChildren(header(container, 'a'))
    fireEvent.click(header(container, 'a'))
    expect(details(container, 'a').open).toBe(true)
    window.getSelection()!.removeAllRanges()
  })

  it('opens again on the second click of a double-click, which has selected a word', () => {
    const { container } = render(thread('a'))
    fireEvent.click(header(container, 'a'), { detail: 1 })
    window.getSelection()!.selectAllChildren(header(container, 'a'))
    fireEvent.click(header(container, 'a'), { detail: 2 })
    expect(details(container, 'a').open).toBe(true)
    window.getSelection()!.removeAllRanges()
  })

  it('folds with text selected elsewhere on the page', () => {
    const { container } = render(thread('a'))
    window.getSelection()!.selectAllChildren(screen.getByText(/after a repot/))
    fireEvent.click(header(container, 'a'))
    expect(details(container, 'a').open).toBe(false)
    window.getSelection()!.removeAllRanges()
  })

  it('folds a comment added after the list mounted', () => {
    const { container, rerender } = render(thread('a'))
    rerender(thread('a', 'b'))
    fireEvent.click(header(container, 'b'))
    expect(details(container, 'b').open).toBe(false)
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
