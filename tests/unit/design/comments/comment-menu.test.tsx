// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CommentMenu } from '@/components/design/comments/comment-menu'
import { Icon } from '@/components/design/ui/icon'

afterEach(cleanup)

const noop = () => {}
const REDDIT = 'https://www.reddit.com/r/PlantClinic/comments/abc123/x/k3x9a/'
const COMMENT = { commentId: 'abc', openOnReddit: REDDIT }

function labels(container: HTMLElement) {
  return [...container.querySelectorAll('li')].map((row) => row.textContent)
}

describe('comment menu', () => {
  it('lists Edit comment, Report, Save, Copy as Markdown, Open on Reddit, Delete comment and Share, in that order', () => {
    const { container } = render(
      <CommentMenu
        {...COMMENT}
        copyMarkdown={{ onClick: noop }}
        delete={{ onClick: noop }}
        edit={{ onClick: noop }}
        openOnReddit="https://www.reddit.com/r/PlantClinic/comments/abc123/x/k3x9a/"
        report={{ onClick: noop }}
        save={{ saved: false, onClick: noop }}
        share={{ onClick: noop }}
      />,
    )
    expect(labels(container)).toEqual([
      'Edit comment',
      'Report',
      'Save',
      'Copy as Markdown',
      'Open on Reddit',
      'Delete comment',
      'Share',
    ])
    expect(container.querySelector('[id$="-title"]')?.textContent).toBe('Options')
  })

  it('shows the outline saved icon for Save and the filled one with Remove from saved, and no pressed state', () => {
    const unsaved = render(<CommentMenu {...COMMENT} save={{ saved: false, onClick: noop }} />)
    const savedIcon = render(<Icon name="saved" />)
    const save = screen.getByRole('button', { name: 'Save', hidden: true })
    expect(save.querySelector('svg')?.innerHTML).toBe(
      savedIcon.container.querySelector('svg')?.innerHTML,
    )
    expect(save.getAttribute('aria-pressed')).toBeNull()

    const saved = render(<CommentMenu {...COMMENT} save={{ saved: true, onClick: noop }} />)
    const filledIcon = render(<Icon name="saved-filled" />)
    const remove = screen.getByRole('button', { name: 'Remove from saved', hidden: true })
    expect(remove.querySelector('svg')?.innerHTML).toBe(
      filledIcon.container.querySelector('svg')?.innerHTML,
    )
    expect(remove.getAttribute('aria-pressed')).toBeNull()
    expect(saved.container.querySelector('li')?.textContent).toBe('Remove from saved')
    expect(unsaved.container.querySelector('li')?.textContent).toBe('Save')
  })

  it('leaves out every row it is not given, such as for a signed-out reader', () => {
    const { container } = render(
      <CommentMenu
        {...COMMENT}
        openOnReddit="https://www.reddit.com/r/PlantClinic/comments/abc123/x/k3x9a/"
      />,
    )
    expect(labels(container)).toEqual(['Open on Reddit'])
    const link = screen.getByRole('link', { name: 'Open on Reddit', hidden: true })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  it('builds the panel id from the comment, so two comments of a thread never share one', () => {
    const { container } = render(
      <>
        <CommentMenu commentId="aaa" openOnReddit={REDDIT} report={{ onClick: noop }} />
        <CommentMenu commentId="bbb" openOnReddit={REDDIT} report={{ onClick: noop }} />
      </>,
    )
    const ids = [...container.querySelectorAll('[popover]')].map((panel) => panel.id)
    expect(ids).toEqual(['comment-menu-aaa', 'comment-menu-bbb'])
  })

  it('shows exactly Open on Reddit when it is the only row given, as for a signed-out reader', () => {
    const { container } = render(<CommentMenu {...COMMENT} />)
    expect(labels(container)).toEqual(['Open on Reddit'])
    const link = screen.getByRole('link', { name: 'Open on Reddit', hidden: true })
    expect(link.getAttribute('href')).toBe(REDDIT)
  })

  it('submits a row through the form its caller gives, and links one that is a link', () => {
    render(<CommentMenu {...COMMENT} delete={{ action: '/delete' }} edit={{ href: '/edit/abc' }} />)
    expect(
      screen
        .getByRole('button', { name: 'Delete comment', hidden: true })
        .closest('form')
        ?.getAttribute('action'),
    ).toBe('/delete')
    expect(
      screen.getByRole('link', { name: 'Edit comment', hidden: true }).getAttribute('href'),
    ).toBe('/edit/abc')
  })

  it('passes a pending row through, so the menu can show Delete comment running', () => {
    render(<CommentMenu {...COMMENT} delete={{ action: '/delete', pending: true }} />)
    expect(
      screen
        .getByRole('button', { name: 'Delete comment', hidden: true })
        .getAttribute('aria-busy'),
    ).toBe('true')
  })

  it('marks Share as a phone-only row and leaves the other rows for every width', () => {
    const { container } = render(
      <CommentMenu {...COMMENT} report={{ onClick: noop }} share={{ onClick: noop }} />,
    )
    const rows = [...container.querySelectorAll('li')]
    const share = rows.find((row) => row.textContent === 'Share')
    expect(rows[0]?.className).not.toContain('phoneOnly')
    expect(share?.className).toContain('phoneOnly')
  })
})
