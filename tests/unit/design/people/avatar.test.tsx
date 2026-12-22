// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Avatar, getFallbackIconSize } from '@/components/design/people/avatar'

afterEach(cleanup)

describe('avatar', () => {
  it('shows the person icon when there is no picture', () => {
    const { container } = render(<Avatar size={32} />)
    expect(container.querySelector('img')).toBeNull()
    const icon = container.querySelector('svg')!
    expect(icon.getAttribute('aria-hidden')).toBe('true')
    expect(icon.getAttribute('width')).toBe('20')
  })

  it('shows the picture with its description when there is one', () => {
    render(<Avatar alt="PlantClinic" size={48} src="https://example.com/a.png" />)
    const img = screen.getByRole('img', { name: 'PlantClinic' })
    expect(img.getAttribute('width')).toBe('48')
  })

  it('falls back to the icon when the picture is an empty string or null', () => {
    for (const src of ['', null]) {
      const { container, unmount } = render(<Avatar size={24} src={src} />)
      expect(container.querySelector('img')).toBeNull()
      unmount()
    }
  })

  it('names the fallback icon when the avatar has a description', () => {
    render(<Avatar alt="No picture for greg" size={24} />)
    expect(screen.getByRole('img', { name: 'No picture for greg' })).toBeTruthy()
  })

  it('becomes a link when given an href', () => {
    render(<Avatar alt="greg" href="/user/greg" size={32} />)
    expect(screen.getByRole('link', { name: 'greg' }).getAttribute('href')).toBe('/user/greg')
  })

  it.each([
    [16, 10],
    [24, 16],
    [32, 20],
    [48, 30],
  ] as const)('draws the fallback icon at an even size for a %s avatar', (size, icon) => {
    expect(getFallbackIconSize(size)).toBe(icon)
  })
})
