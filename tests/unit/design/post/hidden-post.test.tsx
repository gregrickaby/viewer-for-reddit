// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { HiddenPost } from '@/components/design/post/hidden-post'

afterEach(cleanup)

describe('hidden post', () => {
  it('says the post is hidden and offers Undo as a submit button in a form', () => {
    render(
      <HiddenPost action="/unhide" fields={<input name="id" type="hidden" value="t3_abc" />} />,
    )
    expect(screen.getByText('Post hidden')).toBeTruthy()
    const undo = screen.getByRole('button', { name: 'Undo' })
    expect(undo.getAttribute('type')).toBe('submit')
    expect(undo.closest('form')?.getAttribute('action')).toBe('/unhide')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows Undo as busy and keeps it focusable while pending', () => {
    render(<HiddenPost pending />)
    const undo = screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement
    expect(undo.disabled).toBe(false)
    expect(undo.getAttribute('type')).toBe('button')
    expect(undo.getAttribute('aria-disabled')).toBe('true')
    expect(undo.getAttribute('aria-busy')).toBe('true')
  })

  it('sets no method on a form whose action is a function', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { container } = render(<HiddenPost action={async () => {}} />)
    expect(container.querySelector('form')?.hasAttribute('method')).toBe(false)
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it('announces why Undo failed', () => {
    render(<HiddenPost error="Couldn't undo. Try again." />)
    expect(screen.getByRole('alert').textContent).toBe("Couldn't undo. Try again.")
  })
})
