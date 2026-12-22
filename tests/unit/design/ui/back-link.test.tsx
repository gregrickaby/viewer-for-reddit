// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { BackLink } from '@/components/design/ui/back-link'

afterEach(cleanup)

describe('back link', () => {
  it('is named by where it goes', () => {
    render(<BackLink href="/r/PlantClinic" label="r/PlantClinic" />)
    const link = screen.getByRole('link', { name: 'Back to r/PlantClinic' })
    expect(link.getAttribute('href')).toBe('/r/PlantClinic')
    expect(link.textContent).toBe('')
  })

  it('calls onClick when pressed', () => {
    const onClick = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    render(<BackLink href="/r/PlantClinic" label="r/PlantClinic" onClick={onClick} />)
    fireEvent.click(screen.getByRole('link', { name: 'Back to r/PlantClinic' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
