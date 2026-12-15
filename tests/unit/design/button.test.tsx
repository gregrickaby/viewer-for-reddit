// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Button } from '@/components/design/button'

afterEach(cleanup)

describe('button', () => {
  it('is a plain button that does not submit a form by default', () => {
    render(<Button>Sign in</Button>)
    expect(screen.getByRole('button', { name: 'Sign in' }).getAttribute('type')).toBe('button')
  })

  it('does nothing when disabled', () => {
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick} variant="secondary">
        Cancel
      </Button>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})
