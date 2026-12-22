// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CommentView } from '@/lib/view-models'
import { html } from '@/tests/helpers/views'

const editComment = vi.fn()
vi.mock('@/app/actions/comments', () => ({
  editComment,
  postComment: vi.fn(),
  deleteComment: vi.fn(),
}))
vi.mock('@/components/islands/comment-menu', () => ({ CommentMenu: () => null }))
vi.mock('@/components/islands/vote', () => ({ Vote: () => null }))
vi.mock('@/components/islands/translate-button', () => ({ TranslateButton: () => null }))
vi.mock('@/components/islands/live-time', () => ({ LiveTime: () => null }))
vi.mock('@/components/islands/link-pending-hint', () => ({ LinkPendingHint: () => null }))

const { ThreadComment } = await import('@/components/thread/comment-tree')

afterEach(cleanup)

const comment: CommentView = {
  id: 'c9',
  fullname: 't1_c9',
  postFullname: 't3_abc',
  parentFullname: 't1_c1',
  author: 'spez',
  body: html('<p>Old text</p>'),
  createdUtc: 1_700_000_000,
  editedUtc: null,
  score: 1,
  scoreHidden: false,
  likes: 1,
  saved: false,
  flags: {
    stickied: false,
    locked: false,
    archived: false,
    isSubmitter: false,
    collapsed: false,
  },
  distinguished: null,
  removal: null,
  flair: null,
  permalink: '/r/pics/comments/abc/a_post/c9',
  depth: 0,
  context: null,
  mine: true,
  bodyMarkdown: 'Old text',
}

/** What the thread draws for your comment, from a read of Reddit that may be behind. */
const drawn = (view: CommentView) => (
  <ThreadComment comment={view} depth={0} now={1_700_000_060_000} readOnly={false} />
)

async function save(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Edit comment' }), {
    target: { value: text },
  })
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Save edit' })))
}

const shown = () => document.querySelector('[data-reddit-html]')!.textContent

describe('an edited comment', () => {
  it('shows the saved text while the thread still reads the old one', async () => {
    editComment.mockResolvedValue({ ok: true, data: { body: html('<p>New text</p>') } })
    const view = render(drawn(comment))
    await save('New text')
    // The refreshed thread, served from Reddit's cache.
    view.rerender(drawn({ ...comment }))
    expect(shown()).toBe('New text')
  })

  it('shows what the thread reads once it moves on', async () => {
    editComment.mockResolvedValue({ ok: true, data: { body: html('<p>Mine</p>') } })
    const view = render(drawn({ ...comment, fullname: 't1_c10', body: html('<p>Before</p>') }))
    await save('Mine')
    view.rerender(drawn({ ...comment, fullname: 't1_c10', body: html('<p>Later edit</p>') }))
    expect(shown()).toBe('Later edit')
  })
})
