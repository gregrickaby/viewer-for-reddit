// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ListRows } from '@/components/design/ui/list-row'
import { MenuList } from '@/components/design/ui/menu'
import { Toast } from '@/components/design/ui/toast'

const read = (file: string) => readFileSync(file, 'utf8')

afterEach(cleanup)

describe('accessibility the styles decide', () => {
  it.each([
    ['ListRows', ListRows],
    ['MenuList', MenuList],
  ])('keeps the list role on %s, which Safari drops without bullets', (_name, List) => {
    const { container } = render(
      <List>
        <li>One</li>
      </List>,
    )
    expect(container.querySelector('ul')?.getAttribute('role')).toBe('list')
  })

  it('leaves the toast its fade when the reader asks for less motion', () => {
    render(<Toast message="Saved" onClose={() => {}} tone="success" />)
    expect(screen.getByText('Saved').parentElement?.hasAttribute('data-keeps-fade')).toBe(true)
    expect(read('app/styles/base.css')).toContain('*:where(:not([data-keeps-fade])),')
  })

  it('does not hide a control that asks to be seen while a keyboard is on it', () => {
    expect(read('app/styles/utilities.css')).toContain(
      '.visually-hidden:not([data-shown-on-focus]:focus-visible)',
    )
    expect(read('components/design/ui/menu-panel.tsx')).toContain('data-shown-on-focus')
  })

  it('does not set a pointer on a menu row that takes no pointer', () => {
    const [, rule] = /\n {2}\.pending \{([^}]*)\}/.exec(
      read('components/design/ui/menu.module.css'),
    )!
    expect(rule).not.toMatch(/cursor/)
  })

  it("uses the design's font for the whole page", () => {
    expect(read('app/styles/base.css')).toContain('font-family: var(--font-ui);')
  })
})
