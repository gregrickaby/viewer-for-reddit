// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ id: string | null }>
const postComment = vi.fn<(formData: FormData) => Promise<Result>>()
vi.mock('@/app/actions/comments', () => ({ postComment }))
vi.mock('@/lib/toasts', () => ({ toast: vi.fn() }))

const { ThreadMeProvider } = await import('@/components/islands/thread-me')
const { DesignCommentBox } = await import('@/components/islands/design-comment-box')

afterEach(cleanup)

const type = (value: string) =>
  fireEvent.change(screen.getByLabelText('Comment'), { target: { value } })
const submit = () => screen.getByRole('button', { name: 'Comment' })

describe('DesignCommentBox', () => {
  it('clears the box at once, shows the pending comment and sends the form', async () => {
    let settle!: (result: Result) => void
    postComment.mockImplementation(() => new Promise<Result>((resolve) => (settle = resolve)))
    render(<DesignCommentBox label="Comment" me="spez" parent="t3_abc" />)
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

  it('brings the draft back with the reason when Reddit refuses it', async () => {
    postComment.mockResolvedValue({ ok: false, error: { code: 'REDDIT', message: 'Locked.' } })
    render(<DesignCommentBox label="Comment" me="spez" parent="t3_abc" />)
    type('Draft')
    await act(async () => fireEvent.click(submit()))
    expect((screen.getByLabelText('Comment') as HTMLTextAreaElement).value).toBe('Draft')
    expect(screen.getByRole('alert').textContent).toBe('Locked.')
  })

  it('closes the reply details it sits in once the comment posts', async () => {
    postComment.mockResolvedValue({ ok: true, data: { id: 'x' } })
    const { container } = render(
      <details open>
        <DesignCommentBox label="Reply" me="spez" parent="t1_c1" />
      </details>,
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
        <DesignCommentBox label="Reply" me="" parent="t1_c1" />
      </ThreadMeProvider>,
    )
    fireEvent.change(screen.getByLabelText('Reply'), { target: { value: 'Hi' } })
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Reply' })))
    expect(screen.getByText('u/spez · sending…')).toBeTruthy()
    await act(async () => settle({ ok: true, data: { id: 'x' } }))
  })
})
