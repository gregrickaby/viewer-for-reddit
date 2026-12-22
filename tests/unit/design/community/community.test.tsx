// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Community } from '@/components/design/community/community'

afterEach(cleanup)

describe('community', () => {
  it('links to the community and writes the name with the r/ prefix', () => {
    render(<Community href="/r/PlantClinic" name="PlantClinic" />)
    const link = screen.getByRole('link', { name: 'r/PlantClinic' })
    expect(link.getAttribute('href')).toBe('/r/PlantClinic')
  })

  it('shows the r/ icon at 24 pixels when there is no picture', () => {
    const { container } = render(<Community href="/r/PlantClinic" name="PlantClinic" />)
    expect(container.querySelector('img')).toBeNull()
    const icon = container.querySelector('svg')!
    expect(icon.getAttribute('aria-hidden')).toBe('true')
    expect(icon.getAttribute('width')).toBe('24')
    expect(icon.parentElement?.getAttribute('style')).toBeNull()
  })

  it('draws the r/ icon in the community color', () => {
    const { container } = render(
      <Community color="#ff4500" href="/r/PlantClinic" name="PlantClinic" />,
    )
    expect(container.querySelector('svg')?.parentElement?.style.color).toBe('#ff4500')
  })

  it('ignores the color when there is a picture', () => {
    const { container } = render(
      <Community color="#ff4500" href="/r/a" name="a" src="https://example.com/a.png" />,
    )
    expect(container.querySelector('svg')).toBeNull()
  })

  it('shows the picture at 24 pixels without adding to the link name', () => {
    const { container } = render(
      <Community href="/r/PlantClinic" name="PlantClinic" src="https://example.com/a.png" />,
    )
    const img = container.querySelector('img')!
    expect(img.getAttribute('width')).toBe('24')
    expect(img.getAttribute('alt')).toBe('')
    expect(screen.getByRole('link').textContent).toBe('r/PlantClinic')
  })

  it('draws the picture and the fallback icon at 16 pixels when asked, as a compact row does', () => {
    const { container, rerender } = render(
      <Community
        href="/r/PlantClinic"
        name="PlantClinic"
        size={16}
        src="https://example.com/a.png"
      />,
    )
    expect(container.querySelector('img')!.getAttribute('width')).toBe('16')
    rerender(<Community href="/r/PlantClinic" name="PlantClinic" size={16} />)
    expect(container.querySelector('svg')!.getAttribute('width')).toBe('16')
  })
})
