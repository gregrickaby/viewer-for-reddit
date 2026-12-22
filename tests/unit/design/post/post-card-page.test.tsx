import type { ReactNode } from 'react'
// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const linkProps: Record<string, unknown>[] = []
vi.mock('next/link', () => ({
  default: ({
    children,
    prefetch,
    ...props
  }: Record<string, unknown> & { children?: ReactNode }) => {
    linkProps.push({ ...props, prefetch })
    return <a {...(props as object)}>{children}</a>
  },
}))

import { PostCard } from '@/components/design/post/post-card'

afterEach(() => {
  cleanup()
  linkProps.length = 0
})

const base = {
  commentCount: '84',
  commentLabel: '84 comments',
  community: { href: '/r/PugLife', name: 'PugLife' },
  dateTime: '2026-12-15T12:00:00.000Z',
  href: '/r/PugLife/comments/abc/a_title',
  more: <button type="button">More</button>,
  postId: 'abc',
  save: <button type="button">Save</button>,
  share: <button type="button">Share</button>,
  time: '3 hr. ago',
  title: 'A title',
  vote: <button type="button">Vote</button>,
}

const author = { href: '/user/fernfan', name: 'fernfan' }

describe('post card on a post page', () => {
  it('draws the title as the h1 heading the article is labelled by, not a link', () => {
    const { container } = render(
      <PostCard {...base} author={author} kind="text" layout="post" preview="The whole post." />,
    )
    const heading = screen.getByRole('heading', { level: 1, name: 'A title' })
    expect(heading.tagName).toBe('H1')
    expect(heading.id).toBe('post-title-abc')
    expect(heading.querySelector('a')).toBeNull()
    expect(heading.closest('a')).toBeNull()
    expect(screen.queryByRole('link', { name: 'A title' })).toBeNull()
    const article = container.querySelector('article')
    expect(article?.getAttribute('aria-labelledby')).toBe('post-title-abc')
    expect(article?.getAttribute('data-layout')).toBe('post')
    expect(screen.getByText('u/fernfan')).toBeTruthy()
  })

  it('shows the community and the author line together in the header', () => {
    render(
      <PostCard {...base} author={author} kind="text" layout="post" preview="The whole post." />,
    )
    expect(screen.getByRole('link', { name: 'r/PugLife' })).toBeTruthy()
    expect(screen.getByText('u/fernfan')).toBeTruthy()
  })

  it('names the author as plain u/name with no picture in the post layout, and keeps it in the feed', () => {
    const { container } = render(
      <PostCard
        {...base}
        author={{ ...author, src: '/fern.png' }}
        kind="text"
        layout="post"
        preview="Text."
      />,
    )
    const link = screen.getByRole('link', { name: 'u/fernfan' })
    expect(link.querySelector('img, svg')).toBeNull()
    expect(
      container.querySelector('a[href="/user/fernfan"] img, a[href="/user/fernfan"] svg'),
    ).toBeNull()
    cleanup()
    render(<PostCard {...base} author={author} community={undefined} kind="text" preview="Text." />)
    expect(screen.getByRole('link', { name: 'u/fernfan' }).querySelector('img, svg')).not.toBeNull()
  })

  it('renders the same HTML with layout left out as with layout="feed"', () => {
    const omitted = render(<PostCard {...base} kind="text" preview="A preview." />)
    const omittedHtml = omitted.container.innerHTML
    omitted.unmount()
    const feed = render(<PostCard {...base} kind="text" layout="feed" preview="A preview." />)
    expect(feed.container.innerHTML).toBe(omittedHtml)
    expect(omittedHtml).not.toContain('data-layout')
  })

  it('turns prefetch off on the comments link in the post layout only', () => {
    render(<PostCard {...base} author={author} kind="text" layout="post" preview="Text." />)
    const post = linkProps.find((props) => props.href === '#comments')
    expect(post?.prefetch).toBe(false)
    linkProps.length = 0
    cleanup()
    render(<PostCard {...base} kind="text" preview="Text." />)
    const feed = linkProps.filter((props) => props.href === base.href)
    expect(feed.length).toBeGreaterThan(0)
    expect(feed.every((props) => props.prefetch === undefined)).toBe(true)
  })
})

describe('post page header', () => {
  const back = <a href="#back">Back to r/PugLife</a>

  it('puts the back link first, then the community picture, then the two lines of names', () => {
    const { container } = render(
      <PostCard {...base} author={author} back={back} kind="text" layout="post" preview="Text." />,
    )
    const header = container.querySelector('header')!
    const backLink = screen.getByRole('link', { name: 'Back to r/PugLife' })
    const name = screen.getByRole('link', { name: 'r/PugLife' })
    const user = screen.getByRole('link', { name: 'u/fernfan' })
    const picture = header.querySelector('[data-post-icon]')!
    expect(header.contains(backLink)).toBe(true)
    const follows = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(follows(backLink, picture)).toBe(true)
    expect(follows(picture, name)).toBe(true)
    const column = header.querySelector('[data-post-names]')!
    expect(column.contains(name)).toBe(true)
    expect(column.contains(user)).toBe(true)
    expect(column.contains(picture)).toBe(false)
    expect(column.querySelector('time')).not.toBeNull()
  })

  it("shows the author's flair after their name, apart from the post's flair", () => {
    const flair = {
      backgroundColor: null,
      parts: [{ kind: 'text' as const, text: 'Gardener' }],
      textColor: 'dark' as const,
    }
    const { container } = render(
      <PostCard
        {...base}
        author={{ ...author, flair }}
        kind="text"
        layout="post"
        preview="Text."
      />,
    )
    const column = container.querySelector('[data-post-names]')!
    expect(column.textContent).toContain('u/fernfanGardener')
  })
})

describe('PostCard photo link', () => {
  const image = { alt: 'A trail', height: 480, src: 'https://i.redd.it/trail.jpg', width: 640 }

  it('opens the post from a feed photo, marked for the full-screen viewer', () => {
    render(<PostCard {...base} image={image} kind="image" />)
    const link = screen.getByAltText('A trail').closest('a')!
    expect(link.getAttribute('href')).toBe('/r/PugLife/comments/abc/a_title')
    expect(link.dataset).toMatchObject({ alt: 'A trail', src: image.src, width: '640' })
    expect(link.hasAttribute('data-picture')).toBe(true)
  })

  it('goes to the full-size file from the post page, which is already open', () => {
    render(<PostCard {...base} author={author} image={image} kind="image" layout="post" />)
    const link = screen.getByAltText('A trail').closest('a')!
    expect(link.getAttribute('href')).toBe(image.src)
    expect(link.hasAttribute('data-picture')).toBe(true)
  })
})
