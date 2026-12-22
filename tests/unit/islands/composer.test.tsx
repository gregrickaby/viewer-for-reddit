// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

const postComment = vi.fn<() => Promise<ActionResult<{ id: string | null }>>>()
const editComment = vi.fn<() => Promise<ActionResult>>()
vi.mock('@/app/actions/comments', () => ({
  postComment,
  editComment,
  deleteComment: vi.fn(),
}))

const { PendingButton } = await import('@/components/islands/pending-button')
const { CommentEdit } = await import('@/components/islands/comment-edit')

afterEach(() => {
  cleanup()
  editComment.mockReset()
})

describe('PendingButton', () => {
  it('is busy and disabled while its form sends', async () => {
    let finish = () => {}
    render(
      <form action={() => new Promise<void>((resolve) => (finish = resolve))}>
        <PendingButton>Go</PendingButton>
      </form>,
    )
    const button = screen.getByRole('button', { name: 'Go' })
    expect(button.getAttribute('aria-busy')).toBe('false')
    await act(async () => void fireEvent.click(button))
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.hasAttribute('disabled')).toBe(true)
    await act(async () => finish())
  })
})

describe('CommentEdit', () => {
  const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Edit comment' })
  const type = (value: string) => fireEvent.change(field(), { target: { value } })
  const press = (name: string) =>
    act(async () => void fireEvent.click(screen.getByRole('button', { name })))

  /** Your comment with its edit box open, as the thread draws it. */
  function open() {
    const view = render(
      <article>
        <details open>
          <summary>Edit</summary>
          <CommentEdit initial="Hello" thing="t1_c1" />
        </details>
        <button popoverTarget="comment-menu-c1" type="button">
          More
        </button>
      </article>,
    )
    return view.container.querySelector('details')!
  }

  it('starts with the current text and posts the comment it edits', () => {
    open()
    expect(field().value).toBe('Hello')
    expect(document.querySelector<HTMLInputElement>('input[name="thing"]')!.value).toBe('t1_c1')
    expect(screen.getByText('⌘/Ctrl+Enter to save')).toBeTruthy()
  })

  it('says it is saving, sends once however often it is pressed, and closes when saved', async () => {
    let settle!: (result: ActionResult) => void
    editComment.mockImplementation(() => new Promise((resolve) => (settle = resolve)))
    const details = open()
    type('Changed')
    field().focus()
    await press('Save edit')
    await press('Saving…')
    // Cancel waits: it stops the reset, so a browser keeps the text.
    const reset = new Event('reset', { bubbles: true, cancelable: true })
    fireEvent(field().form!, reset)
    expect(reset.defaultPrevented).toBe(true)
    expect(editComment).toHaveBeenCalledTimes(1)
    expect(details.open).toBe(true)
    expect(field().value).toBe('Changed')
    expect(field().readOnly).toBe(true)
    await act(async () => settle({ ok: true, data: undefined }))
    expect(details.open).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More' }))
  })

  it.each([
    ['Reddit refuses it', 'This thread is locked.'],
    ['the session has expired', 'Reddit needs you to sign in again.'],
  ])('keeps the text and says why when %s', async (_, message) => {
    editComment.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message } })
    const details = open()
    type('Changed')
    await press('Save edit')
    expect(field().value).toBe('Changed')
    expect(details.open).toBe(true)
    expect(screen.getByRole('alert').textContent).toBe(message)
  })

  it('ties the shortcut hint to the field, and moves focus there when a save fails', async () => {
    editComment.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message: 'No.' } })
    open()
    const hint = screen.getByText('⌘/Ctrl+Enter to save')
    expect(field().getAttribute('aria-describedby')).toBe(hint.id)
    screen.getByRole('button', { name: 'Save edit' }).focus()
    await press('Save edit')
    expect(document.activeElement).toBe(field())
    expect(field().getAttribute('aria-describedby')!.split(' ')).toEqual([
      hint.id,
      screen.getByRole('alert').id,
    ])
  })

  it('drops the last error while the next save is on its way', async () => {
    editComment.mockResolvedValueOnce({ ok: false, error: { code: 'REDDIT', message: 'No.' } })
    open()
    await press('Save edit')
    // Settled at the end: React holds every later transition behind a pending one.
    let settle!: (result: ActionResult) => void
    editComment.mockReturnValueOnce(new Promise<ActionResult>((resolve) => (settle = resolve)))
    await press('Save edit')
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
    await act(async () => settle({ ok: true, data: undefined }))
  })

  it('counts no unsent text once a save that ended in a newline lands', async () => {
    editComment.mockResolvedValue({ ok: true, data: undefined })
    // The refreshed page brings the text as the server trimmed it.
    const page = (initial: string) => <CommentEdit initial={initial} thing="t1_c1" />
    const view = render(<details open>{page('Hello')}</details>)
    type('Changed\n')
    await press('Save edit')
    view.rerender(<details>{page('Changed')}</details>)
    expect(field().value).toBe(field().defaultValue)
  })

  it('keeps the text when the browser is offline', async () => {
    editComment.mockRejectedValue(new TypeError('Failed to fetch'))
    open()
    type('Changed')
    await press('Save edit')
    expect(field().value).toBe('Changed')
    expect(screen.getByRole('alert').textContent).toBe("Couldn't reach the server. Try again.")
  })

  it('puts the old text back, drops the error and closes on Cancel', async () => {
    editComment.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message: 'no' } })
    const details = open()
    type('Changed')
    await press('Save edit')
    screen.getByRole('button', { name: 'Cancel' }).focus()
    await press('Cancel')
    expect(field().value).toBe('Hello')
    expect(details.open).toBe(false)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More' }))
  })

  it('saves on Cmd or Ctrl+Enter, and not on a plain Enter', () => {
    open()
    const requestSubmit = vi.fn()
    Object.assign(document.querySelector('form')!, { requestSubmit })
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(requestSubmit).not.toHaveBeenCalled()
    fireEvent.keyDown(field(), { key: 'Enter', metaKey: true })
    fireEvent.keyDown(field(), { key: 'Enter', ctrlKey: true })
    expect(requestSubmit).toHaveBeenCalledTimes(2)
  })

  it('ignores a repeated shortcut key and one while a word is composing', () => {
    open()
    const requestSubmit = vi.fn()
    Object.assign(document.querySelector('form')!, { requestSubmit })
    fireEvent.keyDown(field(), { key: 'Enter', metaKey: true, repeat: true })
    fireEvent.keyDown(field(), { key: 'Enter', ctrlKey: true, repeat: true })
    fireEvent.keyDown(field(), { key: 'Enter', metaKey: true, isComposing: true })
    fireEvent.keyDown(field(), { key: 'Enter', ctrlKey: true, isComposing: true })
    expect(requestSubmit).not.toHaveBeenCalled()
  })
})
