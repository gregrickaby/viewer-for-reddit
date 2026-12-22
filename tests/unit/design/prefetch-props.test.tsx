import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

const links: { href: string; prefetch?: boolean }[] = []
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    prefetch,
  }: {
    children: React.ReactNode
    href: string
    prefetch?: boolean
  }) => {
    links.push({ href, prefetch })
    return <a href={href}>{children}</a>
  },
}))

const { CommentMore } = await import('@/components/design/comments/comment-more')
const { SingleThreadNotice } = await import('@/components/design/comments/comment-thread')
const { Comment } = await import('@/components/design/comments/comment')

describe('prefetch on links to the post a comment is shown on', () => {
  it('turns it off for the more link, the notice link and the time link when asked', async () => {
    links.length = 0
    await renderServer(
      <>
        <CommentMore count={2} href="/more" prefetch={false} />
        <SingleThreadNotice href="/all" prefetch={false} />
        <Comment
          author="alice"
          dateTime="2026-12-15T12:00:00.000Z"
          depth={0}
          id="c1"
          permalink="/r/a/comments/b/c/c1"
          prefetch={false}
          score={1}
          time="1 hr. ago"
        />
      </>,
    )
    for (const href of ['/more', '/all', '/r/a/comments/b/c/c1']) {
      expect(links.find((link) => link.href === href)?.prefetch).toBe(false)
    }
  })

  it('leaves Next its default without the prop', async () => {
    links.length = 0
    await renderServer(<CommentMore count={2} href="/more" />)
    expect(links[0]?.prefetch).toBeUndefined()
  })

  it('puts a hint node inside the more link', async () => {
    const out = await renderServer(<CommentMore count={2} hint={<i data-hint="" />} href="/more" />)
    expect(out).toMatch(/<a [^>]*><svg[\s\S]*<i data-hint=""><\/i><\/a>/)
  })
})
