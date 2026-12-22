// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

import { FormattedText, Spoiler, TableScroll } from '@/components/design/ui/formatted-text'

afterEach(cleanup)

describe('formatted text', () => {
  it('is a comment by default and passes a post through as data-place', () => {
    const { container, rerender } = render(<FormattedText>Words</FormattedText>)
    expect(container.firstElementChild?.getAttribute('data-place')).toBe('comment')
    rerender(<FormattedText place="post">Words</FormattedText>)
    expect(container.firstElementChild?.getAttribute('data-place')).toBe('post')
  })

  it('renders its children inside one div and adds no other elements', () => {
    const { container } = render(
      <FormattedText>
        <p>Plain words.</p>
        <p>More words.</p>
      </FormattedText>,
    )
    expect(container.children).toHaveLength(1)
    const root = container.firstElementChild
    expect(root?.tagName).toBe('DIV')
    expect([...(root?.children ?? [])].map((child) => child.tagName)).toEqual(['P', 'P'])
  })

  it('keeps the meaning of headings, nested lists and links', () => {
    render(
      <FormattedText>
        <h2>Heading</h2>
        <ul>
          <li>
            <ul>
              <li>Nested item</li>
            </ul>
          </li>
        </ul>
        <a href="https://example.com">Example</a>
      </FormattedText>,
    )
    expect(screen.getByRole('heading', { level: 2, name: 'Heading' })).toBeTruthy()
    expect(screen.getAllByRole('list')).toHaveLength(2)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Example' }).getAttribute('href')).toBe(
      'https://example.com',
    )
  })

  it('wraps a table in a focusable, named scroll region', () => {
    render(
      <TableScroll>
        <table>
          <tbody>
            <tr>
              <td>Cell</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>,
    )
    const region = screen.getByRole('region', { name: 'Table' })
    expect(region.hasAttribute('data-table-scroll')).toBe(true)
    expect(region.getAttribute('tabindex')).toBe('0')
    expect(region.querySelector('table')).toBeTruthy()
  })

  it('renders the scroll region in static markup, with a custom label', () => {
    const html = renderToStaticMarkup(
      <TableScroll label="Prices">
        <table />
      </TableScroll>,
    )
    expect(html).toContain('data-table-scroll=""')
    expect(html).toContain('tabindex="0"')
    expect(html).toContain('role="region"')
    expect(html).toContain('aria-label="Prices"')
  })
})

describe('spoiler', () => {
  function expectSpoilerMarkup(label: Element | null) {
    expect(label?.tagName).toBe('LABEL')
    expect(label?.hasAttribute('data-spoiler')).toBe(true)
    expect([...(label?.children ?? [])].map((child) => child.tagName)).toEqual(['INPUT', 'SPAN'])
    const input = label?.firstElementChild as HTMLInputElement
    expect(input.type).toBe('checkbox')
    expect(input.checked).toBe(false)
    expect(label?.lastElementChild?.textContent).toBe('The ending')
  }

  it('renders an unchecked checkbox named Show spoiler and one span with its children', () => {
    const { container } = render(<Spoiler>The ending</Spoiler>)
    expectSpoilerMarkup(container.firstElementChild)
    expect(screen.getByRole('checkbox', { name: 'Show spoiler' })).toBeTruthy()
  })

  it('renders the same markup as static HTML', () => {
    const host = document.createElement('div')
    host.innerHTML = renderToStaticMarkup(<Spoiler>The ending</Spoiler>)
    expectSpoilerMarkup(host.firstElementChild)
    expect(host.querySelector('input')?.getAttribute('autocomplete')).toBe('off')
  })
})
