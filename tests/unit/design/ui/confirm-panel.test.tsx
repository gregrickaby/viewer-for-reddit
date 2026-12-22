// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ConfirmPanel } from '@/components/design/ui/confirm-panel'

afterEach(cleanup)

function show(body?: string) {
  return render(
    <ConfirmPanel
      body={body}
      confirm={<button type="submit">Leave</button>}
      id="leave"
      title="Leave r/PugLife?"
    />,
  )
}

describe('a confirm panel', () => {
  it('asks its question, with the line under it, Cancel and then the confirming button', () => {
    show("This can't be undone.")
    const panel = screen.getByRole('dialog', { hidden: true })
    const title = document.getElementById(panel.getAttribute('aria-labelledby')!)!
    expect(title.textContent).toBe('Leave r/PugLife?')
    expect(panel.querySelector('p')!.textContent!.trim()).toBe("This can't be undone.")
    const cancel = screen.getByText('Cancel')
    expect(cancel.getAttribute('popovertarget')).toBe('leave')
    expect(cancel.getAttribute('popovertargetaction')).toBe('hide')
    expect(cancel.nextElementSibling).toBe(screen.getByText('Leave'))
  })

  it('describes itself with the line under the question, so it is read when the panel opens', () => {
    show("This can't be undone.")
    const panel = screen.getByRole('dialog', { hidden: true })
    const body = document.getElementById(panel.getAttribute('aria-describedby') ?? '')
    expect(body?.textContent).toBe("This can't be undone.")
  })

  it('has no line under the question without a body', () => {
    show()
    expect(document.querySelector('p')).toBeNull()
    expect(screen.getByRole('dialog', { hidden: true }).hasAttribute('aria-describedby')).toBe(
      false,
    )
  })
})
