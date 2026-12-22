// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CommentBox } from '@/components/design/comments/comment-box'

afterEach(cleanup)

describe('comment box', () => {
  it('is a native form with a textarea named by its label', () => {
    const { container } = render(
      <CommentBox action="/r/pics/comments/abc/a_post" id="comment-text" label="Add a comment" />,
    )
    const form = container.querySelector('form')!
    expect(form).toBeTruthy()
    expect(form.getAttribute('action')).toBe('/r/pics/comments/abc/a_post')
    const textbox = screen.getByRole('textbox', { name: 'Add a comment' })
    expect(textbox.tagName).toBe('TEXTAREA')
    expect(textbox.getAttribute('id')).toBe('comment-text')
    expect(textbox.getAttribute('name')).toBe('text')
    expect(textbox.getAttribute('placeholder')).toBe('Join the conversation')
  })

  it('takes the field name, limit and placeholder from the page', () => {
    render(
      <CommentBox
        action="/x"
        id="comment-text"
        label="Reply"
        maxLength={40}
        name="comment"
        placeholder="Say something"
      />,
    )
    const textbox = screen.getByRole('textbox', { name: 'Reply' })
    expect(textbox.getAttribute('name')).toBe('comment')
    expect(textbox.getAttribute('maxlength')).toBe('40')
    expect(textbox.getAttribute('placeholder')).toBe('Say something')
  })

  it('keeps a space as the placeholder when the page passes an empty one, so :placeholder-shown still matches', () => {
    render(<CommentBox action="/x" id="c" label="Comment" placeholder="" />)
    expect(screen.getByRole('textbox').getAttribute('placeholder')).toBe(' ')
  })

  it('renders the hidden fields inside the form', () => {
    const { container } = render(
      <CommentBox
        action="/x"
        fields={<input name="parent" type="hidden" value="t3_abc" />}
        id="comment-text"
        label="Add a comment"
      />,
    )
    const hidden = container.querySelector('input[name="parent"]')!
    expect(hidden.getAttribute('value')).toBe('t3_abc')
    expect(hidden.closest('form')).toBe(container.querySelector('form'))
  })

  it('has a reset Cancel and a submit Comment', () => {
    render(<CommentBox action="/x" id="comment-text" label="Add a comment" />)
    const cancel = screen.getByRole('button', { hidden: true, name: 'Cancel' })
    const comment = screen.getByRole('button', { hidden: true, name: 'Comment' })
    expect(cancel.getAttribute('type')).toBe('reset')
    expect(comment.getAttribute('type')).toBe('submit')
  })

  it('uses the submit label the page gives', () => {
    render(<CommentBox action="/x" id="comment-text" label="Add a comment" submitLabel="Post" />)
    expect(screen.getByRole('button', { hidden: true, name: 'Post' }).getAttribute('type')).toBe(
      'submit',
    )
  })

  it('shows an error in an alert', () => {
    render(
      <CommentBox
        action="/x"
        error="Add some text before posting"
        id="comment-text"
        label="Add a comment"
      />,
    )
    expect(screen.getByRole('alert').textContent).toBe('Add some text before posting')
  })

  it('disables the textarea and both buttons', () => {
    render(<CommentBox action="/x" disabled id="comment-text" label="Add a comment" />)
    const textbox = screen.getByRole('textbox', { name: 'Add a comment' }) as HTMLTextAreaElement
    const cancel = screen.getByRole('button', {
      hidden: true,
      name: 'Cancel',
    }) as HTMLButtonElement
    const comment = screen.getByRole('button', {
      hidden: true,
      name: 'Comment',
    }) as HTMLButtonElement
    expect(textbox.disabled).toBe(true)
    expect(cancel.disabled).toBe(true)
    expect(comment.disabled).toBe(true)
  })
})
