// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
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
const { ComposerForm } = await import('@/components/thread/composer-form')

afterEach(cleanup)

describe('PendingButton', () => {
  it('reflects the form status unless told otherwise', () => {
    render(
      <form>
        <PendingButton>Go</PendingButton>
        <PendingButton pending variant="ghost">
          Busy
        </PendingButton>
      </form>,
    )
    expect(screen.getByText('Go').getAttribute('aria-busy')).toBe('false')
    expect(screen.getByText('Busy').hasAttribute('disabled')).toBe(true)
  })
})

describe('ComposerForm', () => {
  it('renders a reply form that posts without JavaScript', () => {
    const { container } = render(
      <ComposerForm label="Comment" me="spez" mode="reply" parent="t3_abc" />,
    )
    expect(screen.getByPlaceholderText('What are your thoughts?')).toBeTruthy()
    expect(container.querySelector<HTMLInputElement>('input[name="parent"]')!.value).toBe('t3_abc')
    expect(screen.getByRole('button', { name: 'Comment' }).getAttribute('type')).toBe('submit')
  })

  it('renders an edit form with the current text', () => {
    const { container } = render(<ComposerForm initial="Hello" mode="edit" thing="t1_c1" />)
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Hello')
    expect(container.querySelector<HTMLInputElement>('input[name="thing"]')!.value).toBe('t1_c1')
    expect(screen.getByRole('button', { name: 'Save edit' })).toBeTruthy()
  })
})
