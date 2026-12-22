// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ICON_NAMES, Icon } from '@/components/design/ui/icon'

afterEach(cleanup)

describe('icon', () => {
  it('draws every named icon in the current text color', () => {
    for (const name of ICON_NAMES) {
      const { container, unmount } = render(<Icon name={name} />)
      const markup = container.innerHTML
      expect(markup).toContain('currentColor')
      expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
      unmount()
    }
  })

  it('has the comment sort and view icons', () => {
    for (const name of [
      'best',
      'top',
      'new',
      'controversial',
      'archive',
      'author',
      'card',
      'card-filled',
      'compact',
    ] as const) {
      expect(ICON_NAMES).toContain(name)
    }
  })

  it('has the outline settings icon beside the filled one', () => {
    expect(ICON_NAMES).toContain('settings')
    expect(ICON_NAMES).toContain('settings-filled')
  })

  it('has the sign out icon for the account menu', () => {
    expect(ICON_NAMES).toContain('logout')
  })

  it('has the text post and gallery icons for the compact card thumbnail', () => {
    expect(ICON_NAMES).toContain('text-post')
    expect(ICON_NAMES).toContain('gallery-filled')
  })

  it('has a size, and a name only when asked', () => {
    render(<Icon name="home" size={48} title="Home" />)
    const svg = screen.getByRole('img', { name: 'Home' })
    expect(svg.getAttribute('width')).toBe('48')
    expect(svg.getAttribute('aria-hidden')).toBeNull()
  })
})
