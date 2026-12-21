// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ saved: boolean }>
const setSaved = vi.fn<(formData: FormData) => Promise<Result>>()
vi.mock('@/app/actions/things', () => ({ setSaved, copyMarkdown: vi.fn() }))
vi.mock('@/app/actions/comments', () => ({ deleteCommentForm: vi.fn() }))
const toast = vi.fn()
vi.mock('@/lib/toasts', () => ({ toast }))
const writeMarkdown = vi.fn<() => Promise<void>>()
vi.mock('@/components/islands/write-markdown', () => ({ writeMarkdown }))

const { DesignCommentMenu } = await import('@/components/islands/design-comment-menu')

const base = {
  id: 'c1',
  fullname: 't1_c1',
  post: 't3_abc',
  postId: 'abc',
  permalink: '/r/a/comments/abc/t/c1',
  saved: false,
  gone: false,
  mine: false,
  editPanelId: null,
}

beforeEach(() => {
  setSaved.mockReset()
  toast.mockReset()
  writeMarkdown.mockReset()
  HTMLElement.prototype.hidePopover = vi.fn()
  HTMLElement.prototype.showPopover = vi.fn()
})
afterEach(cleanup)

describe('DesignCommentMenu', () => {
  it('saves from a form, shows it at once and confirms', async () => {
    setSaved.mockResolvedValue({ ok: true, data: { saved: true } })
    render(<DesignCommentMenu {...base} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Save' })),
    )
    expect(Object.fromEntries(setSaved.mock.calls[0]![0])).toEqual({ id: 't1_c1', saved: 'true' })
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Saved' })
    expect(screen.getByRole('button', { hidden: true, name: 'Remove from saved' })).toBeTruthy()
  })

  it('says why a save failed', async () => {
    setSaved.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message: 'No.' } })
    render(<DesignCommentMenu {...base} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Save' })),
    )
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'No.' })
  })

  it('copies as Markdown and reports it', async () => {
    writeMarkdown.mockResolvedValue()
    render(<DesignCommentMenu {...base} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Copy as Markdown' })),
    )
    expect(writeMarkdown).toHaveBeenCalledWith('t1_c1', 't3_abc')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Copied as Markdown' })
  })

  it('reports a copy that fails', async () => {
    writeMarkdown.mockRejectedValue(new Error('Could not copy.'))
    render(<DesignCommentMenu {...base} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Copy as Markdown' })),
    )
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'Could not copy.' })
  })

  it('leaves out Save and Copy for a comment that is gone', () => {
    render(<DesignCommentMenu {...base} gone />)
    expect(screen.queryByRole('button', { hidden: true, name: 'Save' })).toBeNull()
    expect(screen.queryByRole('button', { hidden: true, name: 'Copy as Markdown' })).toBeNull()
  })

  it('opens the edit form and the delete confirm for your own comment', () => {
    const { container } = render(
      <>
        <details id="edit-c1">
          <summary>Edit</summary>
          <textarea />
        </details>
        <DesignCommentMenu {...base} editPanelId="edit-c1" mine />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Edit comment' }))
    expect(container.querySelector('details')!.open).toBe(true)
    fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Delete comment' }))
    expect(HTMLElement.prototype.showPopover).toHaveBeenCalled()
    expect(
      screen.getByText('Delete this comment? This can\u2019t be undone.'.replace('\u2019', "'")),
    ).toBeTruthy()
  })
})
