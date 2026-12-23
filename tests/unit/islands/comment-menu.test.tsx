// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ saved: boolean }>
const setSaved = vi.fn<(formData: FormData) => Promise<Result>>()
vi.mock('@/app/actions/things', () => ({ setSaved, copyMarkdown: vi.fn() }))
const deleteThing = vi.fn<(formData: FormData) => Promise<ActionResult>>()
vi.mock('@/app/actions/comments', () => ({ deleteThing }))
const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))
const writeMarkdown = vi.fn<() => Promise<void>>()
vi.mock('@/components/islands/write-markdown', () => ({ writeMarkdown }))

const { ThreadMeProvider } = await import('@/components/islands/thread-me')
const { CommentMenu } = await import('@/components/islands/comment-menu')
const { forgetKept } = await import('@/components/islands/kept')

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
  // These tests share fullnames, and what Reddit confirmed is kept for the life of the tab.
  forgetKept()
  setSaved.mockReset()
  toast.mockReset()
  writeMarkdown.mockReset()
  deleteThing.mockReset()
  HTMLElement.prototype.hidePopover = vi.fn()
  HTMLElement.prototype.showPopover = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('CommentMenu', () => {
  it('names the comment in the menu button', () => {
    render(<CommentMenu {...base} about="comment by fernfan, 3h ago" />)
    expect(screen.getByRole('button', { name: 'More comment by fernfan, 3h ago' })).toBeTruthy()
  })

  it('saves from a form, shows it at once and confirms', async () => {
    setSaved.mockResolvedValue({ ok: true, data: { saved: true } })
    render(<CommentMenu {...base} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Save' })),
    )
    expect(Object.fromEntries(setSaved.mock.calls[0]![0])).toEqual({ id: 't1_c1', saved: 'true' })
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Saved' })
    expect(screen.getByRole('button', { hidden: true, name: 'Remove from saved' })).toBeTruthy()
  })

  it('says why a save failed', async () => {
    setSaved.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message: 'No.' } })
    render(<CommentMenu {...base} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Save' })),
    )
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'No.' })
  })

  it('copies as Markdown and reports it', async () => {
    writeMarkdown.mockResolvedValue()
    render(<CommentMenu {...base} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Copy as Markdown' })),
    )
    expect(writeMarkdown).toHaveBeenCalledWith('t1_c1', 't3_abc')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Copied as Markdown' })
  })

  it('reports a copy that fails', async () => {
    writeMarkdown.mockRejectedValue(new Error("Couldn't copy."))
    render(<CommentMenu {...base} />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Copy as Markdown' })),
    )
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: "Couldn't copy." })
  })

  it('leaves out Save and Copy for a comment that is gone', () => {
    render(<CommentMenu {...base} gone />)
    expect(screen.queryByRole('button', { hidden: true, name: 'Save' })).toBeNull()
    expect(screen.queryByRole('button', { hidden: true, name: 'Copy as Markdown' })).toBeNull()
  })

  it('takes a gone comment off the saved list, then drops the row and closes the menu', async () => {
    setSaved.mockResolvedValue({ ok: true, data: { saved: false } })
    render(<CommentMenu {...base} gone saved />)
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Remove from saved' })),
    )
    expect(setSaved).toHaveBeenCalledOnce()
    expect(HTMLElement.prototype.hidePopover).toHaveBeenCalled()
    expect(screen.queryByRole('button', { hidden: true, name: /Save|saved/ })).toBeNull()
  })

  it('opens the edit form and the delete confirm for your own comment', () => {
    const { container } = render(
      <>
        <details id="edit-c1">
          <summary>Edit</summary>
          <textarea />
        </details>
        <CommentMenu {...base} editPanelId="edit-c1" mine />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Edit comment' }))
    expect(container.querySelector('details')!.open).toBe(true)
    fireEvent.click(screen.getByRole('button', { hidden: true, name: 'Delete comment' }))
    expect(HTMLElement.prototype.showPopover).toHaveBeenCalled()
    expect(document.getElementById('delete-c1')!.textContent).toContain("This can't be undone.")
  })

  const confirm = () => screen.getByRole('button', { hidden: true, name: /^Delet(e|ing…)$/ })

  it('sends one delete for two presses, and says it is working', async () => {
    // Settled at the end: React holds every later transition behind a pending one.
    let answer!: (result: ActionResult) => void
    deleteThing.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    render(<CommentMenu {...base} mine />)
    await act(async () => fireEvent.click(confirm()))
    expect(confirm().textContent).toBe('Deleting…')
    expect(confirm().getAttribute('aria-busy')).toBe('true')
    expect(confirm().getAttribute('aria-disabled')).toBe('true')
    await act(async () => fireEvent.click(confirm()))
    expect(deleteThing).toHaveBeenCalledTimes(1)
    expect(Object.fromEntries(deleteThing.mock.calls[0]![0])).toEqual({
      thing: 't1_c1',
      post: 'abc',
    })
    await act(async () => answer({ ok: true, data: undefined }))
  })

  it.each([
    [
      'the server refuses',
      () =>
        Promise.resolve<ActionResult>({
          ok: false,
          error: { code: 'REDDIT', message: "Couldn't reach the server. Try again." },
        }),
    ],
    ['the connection drops', () => Promise.reject<ActionResult>(new Error('offline'))],
  ])('shows why in the panel when %s, with Delete focused', async (_, answer) => {
    panelOpen(true)
    deleteThing.mockImplementation(answer)
    render(<CommentMenu {...base} mine />)
    await act(async () => fireEvent.click(confirm()))
    expect(document.querySelector('#delete-c1 [role="alert"]')?.textContent).toBe(
      "Couldn't reach the server. Try again.",
    )
    expect(confirm().textContent).toBe('Delete')
    expect(document.activeElement).toBe(confirm())
    expect(toast).not.toHaveBeenCalled()
  })

  /** Says whether the confirm panel is showing, which happy-dom can't tell by itself. */
  function panelOpen(open: boolean) {
    const matches = Element.prototype.matches
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
      return selector === ':popover-open' ? open : matches.call(this, selector)
    })
  }

  it.each([
    [
      'the server refuses',
      () => Promise.resolve<ActionResult>({ ok: false, error: { code: 'REDDIT', message: 'No.' } }),
      'No.',
    ],
    [
      'the connection drops',
      () => Promise.reject<ActionResult>(new Error('offline')),
      "Couldn't reach the server. Try again.",
    ],
  ])('says why in a toast when %s after Cancel closed the panel', async (_, answer, message) => {
    panelOpen(false)
    deleteThing.mockImplementation(answer)
    render(<CommentMenu {...base} mine />)
    await act(async () => fireEvent.click(confirm()))
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message })
  })

  it('tells a live thread the comment is deleted', async () => {
    deleteThing.mockResolvedValue({ ok: true, data: undefined })
    const onDeleted = vi.fn()
    render(
      <ThreadMeProvider me="me" onDeleted={onDeleted}>
        <CommentMenu {...base} mine />
      </ThreadMeProvider>,
    )
    await act(async () => fireEvent.click(confirm()))
    expect(onDeleted).toHaveBeenCalledWith('t1_c1')
  })

  it('closes the panel once the comment is deleted', async () => {
    deleteThing.mockResolvedValue({ ok: true, data: undefined })
    render(<CommentMenu {...base} mine />)
    vi.mocked(HTMLElement.prototype.hidePopover).mockClear()
    await act(async () => fireEvent.click(confirm()))
    expect(HTMLElement.prototype.hidePopover).toHaveBeenCalled()
  })
})
