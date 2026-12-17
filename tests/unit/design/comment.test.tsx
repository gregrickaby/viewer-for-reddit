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

type Replies = Parameters<typeof Comment>[0]['replies']

function reply(id: string, depth: number, replies?: Replies, author = `user${id}`) {
  return <Comment {...base} author={author} depth={depth} id={id} replies={replies} />
}

describe('comment replies and folding', () => {
  it('has no details, circle or list when it has no replies and is not folded', () => {
    const { container } = render(<Comment {...base} />)
    expect(container.querySelector('details')).toBeNull()
    expect(container.querySelector('summary')).toBeNull()
    expect(container.querySelector('ul')).toBeNull()
  })

  it('holds its replies in a details that starts open, under the header', () => {
    const { container } = render(<Comment {...base} replies={reply('r1', 1)} />)
    const article = root(container)
    const details = article.querySelector(':scope > details')
    expect(details).not.toBeNull()
    expect(details?.hasAttribute('open')).toBe(true)
    expect(details?.querySelector(':scope > summary')).not.toBeNull()
    expect(details?.querySelector(':scope > ul > li > article#c-r1')).not.toBeNull()
  })

  it('keeps the header outside the summary, so the name and time are never inside a button', () => {
    const { container } = render(<Comment {...base} replies={reply('r1', 1)} />)
    const article = root(container)
    const header = article.querySelector(':scope > header')
    expect(header).not.toBeNull()
    expect(header?.closest('summary')).toBeNull()
    const summary = article.querySelector(':scope > details > summary')!
    expect(summary.querySelector('a, button, header')).toBeNull()
    expect(article.querySelector(':scope > details')?.previousElementSibling).toBe(header)
  })

  it('keeps the body and the action row inside the details, so folding hides them', () => {
    const { container } = render(<Comment {...base} replies={reply('r1', 1)} />)
    const details = root(container).querySelector(':scope > details')!
    expect(details.querySelector(':scope > div > p')?.textContent).toBe(
      'Mine did the same thing after a repot.',
    )
    expect(details.querySelector('[role="group"][aria-label="Comment actions"]')).not.toBeNull()
  })

  it('names the summary after the author, and says [deleted] without one', () => {
    const { container, rerender } = render(<Comment {...base} replies={reply('r1', 1)} />)
    expect(
      root(container).querySelector(':scope > details > summary')?.getAttribute('aria-label'),
    ).toBe('Comment thread by fernfan')
    rerender(<Comment {...base} author={null} authorHref={undefined} replies={reply('r1', 1)} />)
    expect(
      root(container).querySelector(':scope > details > summary')?.getAttribute('aria-label'),
    ).toBe('Comment thread by [deleted]')
  })

  it('adds no ARIA for the open or folded state, which the browser announces', () => {
    const { container } = render(<Comment {...base} replies={reply('r1', 1)} />)
    const summary = root(container).querySelector('summary')!
    expect(summary.hasAttribute('aria-expanded')).toBe(false)
    expect(summary.hasAttribute('role')).toBe(false)
    expect(container.querySelector('details')?.hasAttribute('aria-hidden')).toBe(false)
  })

  it('nests replies three levels deep with their own ids and data attributes', () => {
    const tree = reply('r1', 1, reply('r2', 2, reply('r3', 3)))
    const { container } = render(<Comment {...base} replies={tree} />)
    for (const [id, depth] of [
      ['k3x9a', '0'],
      ['r1', '1'],
      ['r2', '2'],
      ['r3', '3'],
    ] as const) {
      const el = container.querySelector(`#c-${id}`)
      expect(el?.getAttribute('data-comment-depth')).toBe(depth)
      expect(el?.getAttribute('data-comment-score')).toBe('128')
    }
    expect(container.querySelector('#c-r1 > details > ul > li > #c-r2')).not.toBeNull()
    expect(container.querySelector('#c-r2 > details > ul > li > #c-r3')).not.toBeNull()
    expect(container.querySelector('#c-r3 details')).toBeNull()
    expect(container.querySelectorAll('details')).toHaveLength(3)
  })

  it('gives each of several replies its own list item, in order', () => {
    const { container } = render(<Comment {...base} replies={[reply('a', 1), reply('b', 1)]} />)
    const items = container.querySelectorAll(':scope > article > details > ul > li')
    expect([...items].map((li) => li.firstElementChild?.id)).toEqual(['c-a', 'c-b'])
  })

  it('keeps list semantics where list-style none would drop them', () => {
    const { container } = render(<Comment {...base} replies={reply('r1', 1)} />)
    expect(container.querySelector('details > ul')?.getAttribute('role')).toBe('list')
  })

  it('starts folded when told to, with the replies still in the page', () => {
    const { container } = render(<Comment {...base} collapsed replies={reply('r1', 1)} />)
    const details = container.querySelector('details')!
    expect(details.hasAttribute('open')).toBe(false)
    expect(container.querySelector('#c-r1')).not.toBeNull()
    expect(container.querySelector('header')).not.toBeNull()
  })

  it('gives a folded comment with no replies a details too, so it can be opened', () => {
    const { container } = render(<Comment {...base} collapsed />)
    const details = container.querySelector('details')!
    expect(details.hasAttribute('open')).toBe(false)
    expect(details.querySelector(':scope > summary')).not.toBeNull()
    expect(details.querySelector('ul')).toBeNull()
  })

  it('treats an empty replies slot as no replies', () => {
    const { container } = render(<Comment {...base} replies={[]} />)
    expect(container.querySelector('details')).toBeNull()
    render(<Comment {...base} id="z" replies={null} />)
    expect(document.querySelector('#c-z details')).toBeNull()
  })

  it('puts the deeper slot in a list of its own after the replies', () => {
    const { container } = render(
      <Comment
        {...base}
        deeper={<span>3 more replies</span>}
        replies={<Comment {...base} depth={1} id="child" />}
      />,
    )
    const lists = container.querySelectorAll(':scope > article > details > ul')
    expect(lists).toHaveLength(2)
    expect(lists[0]!.querySelector('#c-child')).not.toBeNull()
    expect(lists[1]!.querySelectorAll('li')).toHaveLength(1)
    expect(lists[1]!.textContent).toBe('3 more replies')
  })

  it('adds no second list without a deeper slot', () => {
    const { container } = render(<Comment {...base} replies={<Comment {...base} id="c2" />} />)
    expect(container.querySelectorAll('ul')).toHaveLength(1)
  })
})
