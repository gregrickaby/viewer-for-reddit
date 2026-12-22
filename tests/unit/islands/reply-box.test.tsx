// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/app/actions/comments', () => ({ postComment: vi.fn() }))
vi.mock('@/lib/browser/toasts', () => ({ toast: vi.fn() }))

const { ReplyBox } = await import('@/components/islands/reply-box')

afterEach(cleanup)

/** A comment with its Reply details and the box's row, as the thread draws them. */
const comment = (open = false) => (
  <article>
    <details data-reply="" open={open}>
      <summary>Reply</summary>
    </details>
    <ReplyBox
      fallback={<textarea aria-label="Server reply" data-fallback="" defaultValue="" />}
      me="spez"
      parent="t1_c1"
    />
  </article>
)

describe('ReplyBox', () => {
  it('holds the server form until Reply opens, then the comment box island', async () => {
    const { container } = render(comment())
    expect(container.querySelector('[data-fallback]')).toBeTruthy()
    const details = container.querySelector('details')!
    await act(async () => {
      details.open = true
      fireEvent(details, new Event('toggle'))
    })
    expect(container.querySelector('[data-fallback]')).toBeNull()
    expect(screen.getByLabelText('Reply')).toBeTruthy()
  })

  it('takes over a form opened before hydration', () => {
    const { container } = render(comment(true))
    expect(container.querySelector('[data-fallback]')).toBeNull()
    expect(screen.getByLabelText('Reply')).toBeTruthy()
  })

  it('carries over what was typed into the server form', async () => {
    const { container } = render(comment())
    fireEvent.change(screen.getByLabelText('Server reply'), { target: { value: 'Early' } })
    const details = container.querySelector('details')!
    await act(async () => {
      details.open = true
      fireEvent(details, new Event('toggle'))
    })
    expect(screen.getByLabelText<HTMLTextAreaElement>('Reply').value).toBe('Early')
  })

  it('keeps focus and the caret when it takes over a form being typed in', () => {
    const host = document.body.appendChild(document.createElement('div'))
    host.innerHTML =
      '<article><details data-reply="" open><summary>Reply</summary></details><div></div></article>'
    const row = host.querySelector('article > div') as HTMLElement
    const fallback = <textarea aria-label="Server reply" defaultValue="" />
    row.innerHTML = '<div><textarea aria-label="Server reply"></textarea></div>'
    const before = row.querySelector('textarea')!
    before.value = 'Early words'
    before.focus()
    before.setSelectionRange(2, 5)
    const view = render(<ReplyBox fallback={fallback} me="spez" parent="t1_c1" />, {
      container: row,
      hydrate: true,
    })
    const after = screen.getByLabelText<HTMLTextAreaElement>('Reply')
    expect(document.activeElement).toBe(after)
    expect([after.selectionStart, after.selectionEnd]).toEqual([2, 5])
    view.unmount()
    host.remove()
  })
})

describe('ReplyBox focus', () => {
  it('puts the cursor in the box when Reply is pressed, and again on reopening', async () => {
    const { container } = render(comment())
    const summary = container.querySelector('summary')!
    const details = container.querySelector('details')!
    summary.focus()
    await act(async () => void fireEvent.click(summary))
    expect(details.open).toBe(true)
    expect(document.activeElement).toBe(screen.getByLabelText('Reply'))

    details.open = false
    summary.focus()
    await act(async () => void fireEvent.click(summary))
    expect(document.activeElement).toBe(screen.getByLabelText('Reply'))
  })

  it('leaves focus alone when the box is only drawn, or opened by script', async () => {
    render(comment(true))
    expect(document.activeElement).toBe(document.body)
    cleanup()
    const { container } = render(comment())
    const details = container.querySelector('details')!
    await act(async () => {
      details.open = true
      fireEvent(details, new Event('toggle'))
    })
    expect(document.activeElement).toBe(document.body)
  })
})
