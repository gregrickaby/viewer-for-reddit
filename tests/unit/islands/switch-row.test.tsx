// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SwitchRow } from '@/components/islands/switch-row'

afterEach(cleanup)

const describedBy = (element: HTMLElement) =>
  document.getElementById(element.getAttribute('aria-describedby') ?? '')?.textContent

describe('a settings switch row', () => {
  it('is a switch that is on, described by its explanation', () => {
    render(<SwitchRow checked description="Blur adult pictures" label="Blur" />)
    const toggle = screen.getByRole('switch', { name: /Blur/ })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(describedBy(toggle)).toBe('Blur adult pictures')
  })

  it('is off and has no description when none is given', () => {
    render(<SwitchRow checked={false} label="Autoplay" />)
    const toggle = screen.getByRole('switch', { name: 'Autoplay' })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    expect(toggle.hasAttribute('aria-describedby')).toBe(false)
  })

  it('submits the form it sits in', () => {
    const submit = vi.fn((event: React.FormEvent) => event.preventDefault())
    render(
      <form onSubmit={submit}>
        <SwitchRow checked={false} label="Autoplay" />
      </form>,
    )
    fireEvent.click(screen.getByRole('switch'))
    expect(submit).toHaveBeenCalledOnce()
  })
})
