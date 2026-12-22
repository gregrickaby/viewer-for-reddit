import { Activity } from 'react'
// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ id: string | null }>
const postComment = vi.fn<(formData: FormData) => Promise<Result>>()
vi.mock('@/app/actions/comments', () => ({ postComment }))
const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))

const { ThreadMeProvider } = await import('@/components/islands/thread-me')
const { CommentBox } = await import('@/components/islands/comment-box')

afterEach(cleanup)

const type = (value: string) =>
  fireEvent.change(screen.getByLabelText('Comment'), { target: { value } })
const submit = () => screen.getByRole('button', { name: 'Comment' })

describe('CommentBox', () => {
  it('clears the box at once, shows the pending comment and sends the form', async () => {
    let settle!: (result: Result) => void
    postComment.mockImplementation(() => new Promise<Result>((resolve) => (settle = resolve)))
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Hello there')
    await act(async () => fireEvent.click(submit()))
    expect((screen.getByLabelText('Comment') as HTMLTextAreaElement).value).toBe('')
    expect(screen.getByText('Hello there')).toBeTruthy()
    expect(Object.fromEntries(postComment.mock.calls[0]![0])).toMatchObject({
      parent: 't3_abc',
      text: 'Hello there',
    })
    await act(async () => settle({ ok: true, data: { id: 'x' } }))
  })

  it.each(['metaKey', 'ctrlKey'])(
    'posts on Enter with %s held, and not on Enter alone',
    async (key) => {
      postComment.mockReset()
      postComment.mockResolvedValue({ ok: true, data: { id: 'x' } })
      render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
      type('Hello')
      // happy-dom's own names the form as the submitter, which a browser never does.
      const requestSubmit = vi
        .spyOn(HTMLFormElement.prototype, 'requestSubmit')
        .mockImplementation(function (this: HTMLFormElement) {
          fireEvent.submit(this)
        })
      const box = screen.getByLabelText('Comment')
      await act(async () => fireEvent.keyDown(box, { key: 'Enter' }))
      await act(async () =>
        fireEvent.keyDown(box, { key: 'Enter', [key]: true, isComposing: true }),
      )
      expect(postComment).not.toHaveBeenCalled()
      await act(async () => fireEvent.keyDown(box, { key: 'Enter', [key]: true }))
      expect(postComment).toHaveBeenCalledOnce()
      requestSubmit.mockRestore()
    },
  )

  it.each(['metaKey', 'ctrlKey'])('ignores a repeated Enter with %s held', async (key) => {
    postComment.mockReset()
    postComment.mockResolvedValue({ ok: true, data: { id: 'x' } })
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Hello')
    const requestSubmit = vi.spyOn(HTMLFormElement.prototype, 'requestSubmit')
    const box = screen.getByLabelText('Comment')
    await act(async () => fireEvent.keyDown(box, { key: 'Enter', [key]: true, repeat: true }))
    expect(requestSubmit).not.toHaveBeenCalled()
    expect(postComment).not.toHaveBeenCalled()
    requestSubmit.mockRestore()
  })

  it('brings the draft back with the reason when Reddit refuses it', async () => {
    postComment.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message: 'Locked.' } })
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Draft')
    await act(async () => fireEvent.click(submit()))
    expect((screen.getByLabelText('Comment') as HTMLTextAreaElement).value).toBe('Draft')
    expect(screen.getByRole('alert').textContent).toBe('Locked.')
  })

  it('closes the reply details of its comment once the comment posts', async () => {
    postComment.mockResolvedValue({ ok: true, data: { id: 'x' } })
    const { container } = render(
      <article>
        <details data-reply="" open>
          <summary>Reply</summary>
        </details>
        <CommentBox label="Reply" me="spez" parent="t1_c1" />
      </article>,
    )
    fireEvent.change(screen.getByLabelText('Reply'), { target: { value: 'Hi' } })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Reply' })))
    expect(container.querySelector('details')!.hasAttribute('open')).toBe(false)
  })

  it('names the thread reader on a pending reply when the comment has no name of its own', async () => {
    let settle!: (result: Result) => void
    postComment.mockImplementation(() => new Promise<Result>((resolve) => (settle = resolve)))
    render(
      <ThreadMeProvider me="spez">
        <CommentBox label="Reply" me="" parent="t1_c1" />
      </ThreadMeProvider>,
    )
    fireEvent.change(screen.getByLabelText('Reply'), { target: { value: 'Hi' } })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Reply' })))
    expect(screen.getByText('u/spez').parentElement!.textContent).toBe('u/spez · sending…')
    await act(async () => settle({ ok: true, data: { id: 'x' } }))
  })

  it('keeps both drafts when one fails after more was typed', async () => {
    let settle!: (result: Result) => void
    postComment.mockImplementation(() => new Promise<Result>((resolve) => (settle = resolve)))
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('First')
    await act(async () => fireEvent.click(submit()))
    type('Second')
    await act(async () =>
      settle({ ok: false, error: { code: 'REDDIT', message: 'This thread is locked.' } }),
    )
    expect(screen.getByLabelText<HTMLTextAreaElement>('Comment').value).toBe('First\n\nSecond')
    expect(screen.getByRole('alert').textContent).toBe('This thread is locked.')
  })

  it('sends the same text once while it is on its way', async () => {
    postComment.mockClear()
    let settle!: (result: Result) => void
    postComment.mockImplementation(() => new Promise<Result>((resolve) => (settle = resolve)))
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Once')
    await act(async () => fireEvent.click(submit()))
    type('Once')
    await act(async () => fireEvent.click(submit()))
    expect(postComment).toHaveBeenCalledTimes(1)
    await act(async () => settle({ ok: true, data: { id: 'x' } }))
  })

  it.each([
    ['the session has expired', 'Reddit needs you to sign in again.'],
    ['the thread was locked while typing', 'This thread is locked.'],
  ])('keeps the text when %s', async (_, message) => {
    postComment.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message } })
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Draft')
    await act(async () => fireEvent.click(submit()))
    expect(screen.getByLabelText<HTMLTextAreaElement>('Comment').value).toBe('Draft')
    expect(screen.getByRole('alert').textContent).toBe(message)
  })

  it('moves focus to the field when a send fails', async () => {
    postComment.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message: 'No.' } })
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Draft')
    submit().focus()
    await act(async () => fireEvent.click(submit()))
    expect(document.activeElement).toBe(screen.getByLabelText('Comment'))
  })

  it('keeps the text when the browser is offline', async () => {
    postComment.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Draft')
    await act(async () => fireEvent.click(submit()))
    expect(screen.getByLabelText<HTMLTextAreaElement>('Comment').value).toBe('Draft')
    expect(screen.getByRole('alert').textContent).toBe("Couldn't reach the server. Try again.")
  })

  it('puts the early draft in once, never over newer text or a box already sent', async () => {
    postComment.mockResolvedValue({ ok: true, data: { id: 'x' } })
    const page = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <CommentBox draft="Early" label="Comment" me="spez" parent="t3_abc" />
      </Activity>
    )
    const view = render(page('visible'))
    const hideAndShow = async () => {
      await act(async () => view.rerender(page('hidden')))
      await act(async () => view.rerender(page('visible')))
    }
    type('Newer')
    await hideAndShow()
    expect(screen.getByLabelText<HTMLTextAreaElement>('Comment').value).toBe('Newer')
    await act(async () => fireEvent.click(submit()))
    await hideAndShow()
    expect(screen.getByLabelText<HTMLTextAreaElement>('Comment').value).toBe('')
  })

  it('has its live region in the page before anything is sending', () => {
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    const list = screen.getByRole('list')
    expect(list.getAttribute('aria-live')).toBe('polite')
    expect(list.childElementCount).toBe(0)
  })

  const reply = () =>
    render(
      <article>
        <details data-reply="" open>
          <summary>Reply</summary>
        </details>
        <CommentBox label="Reply" me="spez" parent="t1_c1" />
      </article>,
    )
  const field = () => screen.getByLabelText<HTMLTextAreaElement>('Reply')
  async function sendReply(text: string) {
    fireEvent.change(field(), { target: { value: text } })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Reply' })))
  }
  function held() {
    const settlers: ((result: Result) => void)[] = []
    postComment.mockReset()
    postComment.mockImplementation(() => new Promise<Result>((resolve) => settlers.push(resolve)))
    return settlers
  }
  const ok: Result = { ok: true, data: { id: 'x' } }
  const refused: Result = { ok: false, error: { code: 'REDDIT', message: 'No.' } }

  it('stays open while another reply is on its way, and opens again for a failed one', async () => {
    const settlers = held()
    const { container } = reply()
    const details = container.querySelector('details')!
    await sendReply('A')
    await sendReply('B')
    await act(async () => settlers[0]!(ok))
    expect(details.open).toBe(true)
    details.open = false
    await act(async () => settlers[1]!(refused))
    expect(details.open).toBe(true)
    expect(field().value).toBe('B')
  })

  it('sends the same words again when the reader means to', async () => {
    const settlers = held()
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
    reply()
    await sendReply('Same')
    now.mockReturnValue(1_005_000)
    await sendReply('Same')
    expect(postComment).toHaveBeenCalledTimes(2)
    await act(async () => settlers.forEach((settle) => settle(ok)))
    now.mockRestore()
  })

  it('keeps two failed replies in the order they were sent', async () => {
    const settlers = held()
    reply()
    await sendReply('A')
    await sendReply('B')
    await act(async () => settlers.forEach((settle) => settle(refused)))
    expect(field().value).toBe('A\n\nB')
  })
})

describe('a send that fails after the box is gone', () => {
  it('says so', async () => {
    let settle!: (result: Result) => void
    postComment.mockImplementation(() => new Promise<Result>((resolve) => (settle = resolve)))
    const { unmount } = render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Hello there')
    await act(async () => fireEvent.click(submit()))
    unmount()
    await act(async () => settle({ ok: false, error: { code: 'REDDIT', message: 'No.' } }))
    const { toast } = await import('@/lib/browser/toasts')
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'No.' })
  })

  it('puts the text back in a box that was only hidden', async () => {
    let settle!: (result: Result) => void
    postComment.mockImplementation(() => new Promise<Result>((resolve) => (settle = resolve)))
    const box = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <CommentBox label="Comment" me="spez" parent="t3_abc" />
      </Activity>
    )
    const { rerender } = render(box('visible'))
    type('Hello there')
    await act(async () => fireEvent.click(submit()))
    rerender(box('hidden'))
    await act(async () => settle({ ok: false, error: { code: 'REDDIT', message: 'No.' } }))
    rerender(box('visible'))
    expect(screen.getByLabelText<HTMLTextAreaElement>('Comment').value).toBe('Hello there')
  })
})

describe('CommentBox while the comments are searched', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it.each([
    ['?q=ferns', 1],
    ['', 0],
  ])('says a sent comment was posted at %j %i times', async (search, times) => {
    window.history.replaceState(null, '', `/r/pics/comments/abc${search}`)
    toast.mockClear()
    postComment.mockResolvedValue({ ok: true, data: { id: 'x' } })
    render(<CommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Hello')
    await act(async () => fireEvent.click(submit()))
    expect(toast).toHaveBeenCalledTimes(times)
    if (times) {
      expect(toast).toHaveBeenCalledWith({
        tone: 'success',
        message: 'Posted. Clear the search to see it.',
      })
    }
  })
})
