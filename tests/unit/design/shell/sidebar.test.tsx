// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Sidebar } from '@/components/design/shell/sidebar'

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.nav
})

function setup(nav: 'collapsed' | 'expanded') {
  document.documentElement.dataset.nav = nav
  const { container } = render(
    <>
      <Sidebar id="nav" toggle={<button type="button">Toggle</button>}>
        <a href="#home">Home</a>
      </Sidebar>
      <p>Page</p>
    </>,
  )
  const column = container.querySelector('nav')!.parentElement!
  return {
    button: screen.getByRole('button', { name: 'Toggle' }),
    column,
    link: screen.getByRole('link', { name: 'Home' }),
    zone: container.querySelector('[data-hover-zone]')!,
    isOpen: () => column.hasAttribute('data-flyout'),
  }
}

const move = (element: Element, pointerType = 'mouse') =>
  fireEvent.pointerMove(element, { pointerType })

describe('Sidebar flyout', () => {
  it('opens under a mouse on the strip or the sidebar, and stays open on the button', () => {
    const { button, column, isOpen, link, zone } = setup('collapsed')
    move(zone)
    expect(isOpen()).toBe(true)
    move(link)
    move(button)
    fireEvent.pointerOut(link, { pointerType: 'mouse', relatedTarget: button })
    expect(isOpen()).toBe(true)
    fireEvent.pointerOut(button, {
      pointerType: 'mouse',
      relatedTarget: screen.getByText('Page'),
    })
    expect(column.hasAttribute('data-flyout')).toBe(false)
  })

  it('stays closed under a mouse on the button, and for a touch', () => {
    const { button, isOpen, zone } = setup('collapsed')
    move(button)
    expect(isOpen()).toBe(false)
    move(zone, 'touch')
    expect(isOpen()).toBe(false)
  })

  it('closes on a press of the button, and never opens while expanded', () => {
    const open = setup('collapsed')
    move(open.zone)
    fireEvent.click(open.button)
    expect(open.isOpen()).toBe(false)
    cleanup()

    const expanded = setup('expanded')
    move(expanded.link)
    expect(expanded.isOpen()).toBe(false)
  })
})
