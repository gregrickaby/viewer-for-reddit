// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Switch } from '@/components/design/ui/switch'

afterEach(cleanup)

describe('switch', () => {
  it('is a submit button with the switch role, so a form saves it without JavaScript', () => {
    render(<Switch label="Show NSFW" name="nsfw" on value="off" />)
    const control = screen.getByRole('switch', { name: 'Show NSFW' })
    expect(control.tagName).toBe('BUTTON')
    expect(control.getAttribute('type')).toBe('submit')
    expect(control.getAttribute('name')).toBe('nsfw')
    expect(control.getAttribute('value')).toBe('off')
  })

  it('says whether it is on in aria-checked', () => {
    render(
      <>
        <Switch label="Off one" on={false} />
        <Switch label="On one" on />
      </>,
    )
    expect(screen.getByRole('switch', { name: 'Off one' }).getAttribute('aria-checked')).toBe(
      'false',
    )
    expect(screen.getByRole('switch', { name: 'On one' }).getAttribute('aria-checked')).toBe('true')
  })

  it('draws the check only when on', () => {
    const { container, rerender } = render(<Switch label="Blur" on={false} />)
    expect(container.querySelector('svg')).toBeNull()
    rerender(<Switch label="Blur" on />)
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 12 12')
  })

  it('names the switch by its label and describes it with the description', () => {
    render(<Switch description="Posts marked 18+ show in feeds." label="Show NSFW" on={false} />)
    const control = screen.getByRole('switch', { name: 'Show NSFW' })
    const describedBy = control.getAttribute('aria-describedby')!
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'Posts marked 18+ show in feeds.',
    )
  })

  it('has no description reference without a description', () => {
    render(<Switch label="Blur" on={false} />)
    expect(screen.getByRole('switch').hasAttribute('aria-describedby')).toBe(false)
  })

  it('does nothing when disabled', () => {
    const onClick = vi.fn()
    render(<Switch disabled label="Blur" on onClick={onClick} />)
    const control = screen.getByRole('switch', { name: 'Blur' })
    expect((control as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(control)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('submits its form when pressed', () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <Switch label="Blur" on={false} />
      </form>,
    )
    fireEvent.click(screen.getByRole('switch'))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
