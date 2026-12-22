// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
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
}

const MARKS = ['Stickied post', 'Locked post', 'Archived post']

describe('post card status marks', () => {
  it('draws no mark, tag row or distinguished label when no prop is set', () => {
    const { container } = render(<PostCard {...base} kind="text" />)
    expect(screen.queryAllByRole('img')).toHaveLength(0)
    expect(container.querySelector('p[class*="tags"]')).toBeNull()
    expect(container.textContent).not.toMatch(/MOD|ADMIN|Spoiler|NSFW/)
  })

  it('names each icon by text, one prop at a time', () => {
    for (const [props, name] of [
      [{ pinned: true }, 'Stickied post'],
      [{ locked: true }, 'Locked post'],
      [{ archived: true }, 'Archived post'],
    ] as const) {
      const { unmount } = render(<PostCard {...base} {...props} kind="text" />)
      expect(screen.getAllByRole('img').map((el) => el.getAttribute('aria-label'))).toEqual([name])
      unmount()
    }
  })

  it('orders the icons pinned, locked, archived, before the More button', () => {
    render(<PostCard {...base} archived kind="text" locked pinned />)
    const header = screen.getByRole('banner')
    const names = within(header)
      .getAllByRole('img')
      .map((el) => el.getAttribute('aria-label'))
    expect(names).toEqual(MARKS)
    const marks = within(header).getAllByRole('img')
    const more = within(header).getByRole('button', { name: 'More' })
    expect(marks[2]!.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows the Spoiler tag alone, after NSFW when both are set', () => {
    const { container, rerender } = render(<PostCard {...base} kind="text" spoiler />)
    const row = () => container.querySelector('p[class*="tags"]')!
    expect(row().textContent).toBe('Spoiler')
    rerender(<PostCard {...base} kind="text" nsfw spoiler />)
    expect(row().textContent).toBe('NSFWSpoiler')
    rerender(<PostCard {...base} kind="text" nsfw />)
    expect(row().textContent).toBe('NSFW')
  })

  it('marks a moderator or admin post with a label and the short text', () => {
    const { rerender } = render(<PostCard {...base} distinguished="moderator" kind="text" />)
    const mod = screen.getByRole('img', { name: 'Post distinguished by moderator' })
    expect(mod.textContent).toBe('MOD')
    rerender(<PostCard {...base} distinguished="admin" kind="text" />)
    expect(screen.getByRole('img', { name: 'Post distinguished by admin' }).textContent).toBe(
      'ADMIN',
    )
    rerender(<PostCard {...base} distinguished={null} kind="text" />)
    expect(screen.queryAllByRole('img')).toHaveLength(0)
  })

  it('takes the post view model distinguished value as it is', () => {
    const labels: [PostView['distinguished'], string | null][] = [
      ['moderator', 'Post distinguished by moderator'],
      ['admin', 'Post distinguished by admin'],
      [null, null],
    ]
    for (const [distinguished, label] of labels) {
      const { unmount } = render(<PostCard {...base} distinguished={distinguished} kind="text" />)
      const names = screen.queryAllByRole('img').map((el) => el.getAttribute('aria-label'))
      expect(names).toEqual(label ? [label] : [])
      unmount()
    }
  })
})
