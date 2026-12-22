// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ScrollTopButton } from '@/components/design/shell/scroll-top-button'

afterEach(cleanup)

describe('scroll top button', () => {
  it('is a button named Scroll to top', () => {
    render(<ScrollTopButton onClick={vi.fn()} shown />)
    const button = screen.getByRole('button', { name: 'Scroll to top' })
    expect(button.tagName).toBe('BUTTON')
    expect(button.getAttribute('type')).toBe('button')
  })

  it('calls onClick when shown and pressed', () => {
    const onClick = vi.fn()
    render(<ScrollTopButton onClick={onClick} shown />)
    fireEvent.click(screen.getByRole('button', { name: 'Scroll to top' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('is inert when hidden', () => {
    const { container } = render(<ScrollTopButton onClick={vi.fn()} shown={false} />)
    const button = container.querySelector('button')!
    expect(button.hasAttribute('inert')).toBe(true)
    expect(button.getAttribute('data-shown')).toBe('false')
  })

  it('is not inert when shown', () => {
    render(<ScrollTopButton onClick={vi.fn()} shown />)
    const button = screen.getByRole('button', { name: 'Scroll to top' })
    expect(button.hasAttribute('inert')).toBe(false)
    expect(button.getAttribute('data-shown')).toBe('true')
  })
})
