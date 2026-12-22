// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Action } from '@/components/design/ui/action'

afterEach(cleanup)

describe('action', () => {
  it('is named by its label', () => {
    render(<Action icon="saved" label="Save" place="post" />)
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
  })

  it('is named by aria-label when there is no visible label', () => {
    render(<Action aria-label="More actions" icon="more" place="comment" />)
    const button = screen.getByRole('button', { name: 'More actions' })
    expect(button.textContent).toBe('')
  })

  it('lets a bare count carry a clearer name', () => {
    render(<Action aria-label="84 comments" icon="comment" label="84" place="post" />)
    expect(screen.getByRole('button', { name: '84 comments' }).textContent).toBe('84')
  })

  it('draws no icon when none is given', () => {
    const { container } = render(<Action label="Translate" place="comment" />)
    expect(container.querySelector('svg')).toBeNull()
    expect(screen.getByRole('button', { name: 'Translate' }).textContent).toBe('Translate')
  })

  it('hides the icon from assistive tech', () => {
    const { container } = render(<Action icon="share" label="Share" place="post" />)
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('draws a header action with a 20px icon', () => {
    const { container } = render(<Action aria-label="Menu" icon="menu" place="header" />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('width')).toBe('20')
    expect(svg.getAttribute('height')).toBe('20')
    expect(screen.getByRole('button', { name: 'Menu' })).toBeTruthy()
  })

  it('keeps a 16px icon in the other places', () => {
    const { container } = render(<Action icon="share" label="Share" place="post" />)
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('16')
  })
})
