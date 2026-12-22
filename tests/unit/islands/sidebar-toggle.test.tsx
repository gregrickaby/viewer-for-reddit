// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { SidebarToggle } from '@/components/islands/sidebar-toggle'

const root = document.documentElement

// happy-dom has no popover methods, which the button's tooltip calls on focus.
beforeAll(() => {
  HTMLElement.prototype.showPopover = () => {}
  HTMLElement.prototype.hidePopover = () => {}
})

afterEach(() => {
  cleanup()
  root.removeAttribute('data-nav')
  vi.restoreAllMocks()
})

describe('SidebarToggle', () => {
  it('collapses and expands the navigation, keeping focus on its button', () => {
    root.dataset.nav = 'expanded'
    const written = vi.spyOn(document, 'cookie', 'set')
    render(<SidebarToggle controls="app-sidebar" />)

    const button = screen.getByRole('button', { name: 'Collapse navigation' })
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(button.getAttribute('aria-controls')).toBe('app-sidebar')
    expect(button.getAttribute('type')).toBe('button')
    button.focus()

    fireEvent.click(button)
    expect(root.dataset.nav).toBe('collapsed')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.getAttribute('aria-label')).toBe('Expand navigation')
    expect(written).toHaveBeenLastCalledWith(
      'rv_nav=collapsed; Path=/; Max-Age=31536000; SameSite=Lax; Secure',
    )
    expect(document.activeElement).toBe(button)

    fireEvent.click(button)
    expect(root.dataset.nav).toBe('expanded')
    expect(button.getAttribute('aria-label')).toBe('Collapse navigation')
    expect(written).toHaveBeenLastCalledWith(
      'rv_nav=expanded; Path=/; Max-Age=31536000; SameSite=Lax; Secure',
    )
  })

  it('starts from the remembered choice', () => {
    root.dataset.nav = 'collapsed'
    render(<SidebarToggle controls="app-sidebar" />)
    const button = screen.getByRole('button', { name: 'Expand navigation' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })

  it('renders as expanded on the server, which never reads the cookie', () => {
    root.dataset.nav = 'collapsed'
    const out = renderToString(<SidebarToggle controls="app-sidebar" />)
    expect(out).toContain('aria-expanded="true"')
  })
})
