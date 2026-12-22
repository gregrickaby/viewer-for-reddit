// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Checkbox } from '@/components/design/ui/checkbox'

afterEach(cleanup)

describe('checkbox', () => {
  it('is a submit button with the checkbox role, so a form saves it without JavaScript', () => {
    render(<Checkbox checked label="Pets" name="member" value="false" />)
    const box = screen.getByRole('checkbox', { name: 'Pets' })
    expect(box.tagName).toBe('BUTTON')
    expect(box.getAttribute('type')).toBe('submit')
    expect(box.getAttribute('name')).toBe('member')
    expect(box.getAttribute('value')).toBe('false')
  })

  it('says whether it is ticked in aria-checked, and draws a different box', () => {
    const { container, rerender } = render(<Checkbox checked={false} label="Pets" />)
    const empty = container.querySelector('path')!.getAttribute('d')
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('false')
    rerender(<Checkbox checked label="Pets" />)
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('true')
    expect(container.querySelector('path')!.getAttribute('d')).not.toBe(empty)
    expect(container.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 20 20')
  })

  it('ties an error message to the box and marks the box invalid', () => {
    render(<Checkbox checked={false} error="Pick at least one" label="Pets" />)
    const box = screen.getByRole('checkbox', { name: 'Pets' })
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(box.getAttribute('aria-describedby')!)?.textContent).toBe(
      'Pick at least one',
    )
  })

  it('has no invalid mark or description without an error', () => {
    render(<Checkbox checked={false} label="Pets" />)
    const box = screen.getByRole('checkbox')
    expect(box.hasAttribute('aria-invalid')).toBe(false)
    expect(box.hasAttribute('aria-describedby')).toBe(false)
  })

  it('does nothing when disabled', () => {
    const onClick = vi.fn()
    render(<Checkbox checked disabled label="Pets" onClick={onClick} />)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(onClick).not.toHaveBeenCalled()
  })

  it('submits its form when pressed', () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <Checkbox checked={false} label="Pets" />
      </form>,
    )
    fireEvent.click(screen.getByRole('checkbox'))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
