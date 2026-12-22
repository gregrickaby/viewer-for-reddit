// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PostMenu } from '@/components/design/post/post-menu'

afterEach(cleanup)

const noop = () => {}
const POST = { postId: 'abc' }

function labels(container: HTMLElement) {
  return [...container.querySelectorAll('li')].map((row) => row.textContent)
}

describe('post menu', () => {
  it('lists Follow post, Hide, Report, Copy as Markdown and Open on Reddit, in that order', () => {
    const { container } = render(
      <PostMenu
        {...POST}
        copyMarkdown={{ onClick: noop }}
        follow={{ following: false, onClick: noop }}
        hide={{ onClick: noop }}
        openOnReddit="https://www.reddit.com/r/PugLife/comments/abc/"
        report={{ onClick: noop }}
      />,
    )
    expect(labels(container)).toEqual([
      'Follow post',
      'Hide',
      'Report',
      'Copy as Markdown',
      'Open on Reddit',
    ])
    expect(container.querySelector('[id$="-title"]')?.textContent).toBe('Options')
  })

  it('says Following, on a gray row, when the post is followed', () => {
    render(<PostMenu {...POST} follow={{ following: true, onClick: noop }} />)
    const row = screen.getByRole('button', { name: 'Following', hidden: true })
    expect(row.getAttribute('aria-pressed')).toBe('true')
  })

  it('leaves out every row it is not given, such as for a signed-out reader', () => {
    const { container } = render(
      <PostMenu {...POST} openOnReddit="https://www.reddit.com/r/PugLife/comments/abc/" />,
    )
    expect(labels(container)).toEqual(['Open on Reddit'])
  })

  it('builds the panel id from the post, so two posts of a feed never share one', () => {
    const { container } = render(
      <>
        <PostMenu hide={{ onClick: noop }} postId="aaa" />
        <PostMenu hide={{ onClick: noop }} postId="bbb" />
      </>,
    )
    const ids = [...container.querySelectorAll('[popover]')].map((panel) => panel.id)
    expect(ids).toEqual(['post-menu-aaa', 'post-menu-bbb'])
  })

  it('draws nothing when no row is left, so a deleted post has no dead button', () => {
    const { container } = render(<PostMenu {...POST} />)
    expect(container.innerHTML).toBe('')
  })

  it('submits a row through the form its caller gives, and links one that is a link', () => {
    render(<PostMenu {...POST} hide={{ action: '/hide' }} report={{ href: '/report/abc' }} />)
    expect(
      screen
        .getByRole('button', { name: 'Hide', hidden: true })
        .closest('form')
        ?.getAttribute('action'),
    ).toBe('/hide')
    expect(screen.getByRole('link', { name: 'Report', hidden: true }).getAttribute('href')).toBe(
      '/report/abc',
    )
  })

  it('passes a pending row through, so the menu can show Hide running', () => {
    render(<PostMenu {...POST} hide={{ action: '/hide', pending: true }} />)
    expect(
      screen.getByRole('button', { name: 'Hide', hidden: true }).getAttribute('aria-busy'),
    ).toBe('true')
  })
})
