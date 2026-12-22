// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SearchBox } from '@/components/design/search/search-box'

afterEach(cleanup)

describe('search box', () => {
  it('is a GET form with its action, field name and hidden fields', () => {
    const { container } = render(
      <SearchBox action="/search" name="topic">
        <input name="tab" type="hidden" value="posts" />
      </SearchBox>,
    )
    const form = container.querySelector('form')!
    expect(container.querySelector('search')).not.toBeNull()
    expect(form.getAttribute('method')).toBe('get')
    expect(form.getAttribute('action')).toBe('/search')
    const input = screen.getByRole('searchbox', { name: 'Search Reddit' })
    expect(input.getAttribute('name')).toBe('topic')
    expect(input.getAttribute('type')).toBe('search')
    expect(input.getAttribute('enterkeyhint')).toBe('search')
    expect(input.getAttribute('autocomplete')).toBe('off')
    expect(input.getAttribute('autocorrect')).toBe('off')
    expect(input.getAttribute('autocapitalize')).toBe('none')
    expect(input.getAttribute('spellcheck')).toBe('false')
    expect(input.getAttribute('placeholder')).toBe('Search Reddit')
    expect(form.querySelector('input[name="tab"]')).not.toBeNull()
  })

  it('uses the placeholder as the accessible name and accepts a default value', () => {
    render(
      <SearchBox action="/search" defaultValue="mechanical keyboards" placeholder="Find a post" />,
    )
    const input = screen.getByRole('searchbox', { name: 'Find a post' }) as HTMLInputElement
    expect(input.value).toBe('mechanical keyboards')
  })

  it('calls onQueryChange with the current text on every input event', () => {
    const onQueryChange = vi.fn()
    render(<SearchBox action="/search" onQueryChange={onQueryChange} />)
    const input = screen.getByRole('searchbox', { name: 'Search Reddit' })
    fireEvent.input(input, { target: { value: 'mechanical' } })
    expect(onQueryChange).toHaveBeenCalledTimes(1)
    expect(onQueryChange).toHaveBeenLastCalledWith('mechanical')
    fireEvent.input(input, { target: { value: 'mechanical keyboards' } })
    expect(onQueryChange).toHaveBeenCalledTimes(2)
    expect(onQueryChange).toHaveBeenLastCalledWith('mechanical keyboards')
  })

  it('clears the value, focuses the input, calls onQueryChange with empty text once and does not submit', () => {
    const onQueryChange = vi.fn()
    const { container } = render(
      <SearchBox
        action="/search"
        defaultValue="mechanical keyboards"
        onQueryChange={onQueryChange}
      />,
    )
    const form = container.querySelector('form')!
    const onSubmit = vi.fn((event: Event) => event.preventDefault())
    form.addEventListener('submit', onSubmit)
    const input = screen.getByRole('searchbox', { name: 'Search Reddit' }) as HTMLInputElement
    const clear = screen.getByRole('button', { name: 'Clear search' })
    expect(clear.getAttribute('type')).toBe('button')
    fireEvent.click(clear)
    expect(input.value).toBe('')
    expect(document.activeElement).toBe(input)
    expect(onQueryChange).toHaveBeenCalledTimes(1)
    expect(onQueryChange).toHaveBeenCalledWith('')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('works without an onQueryChange handler', () => {
    render(<SearchBox action="/search" defaultValue="keyboards" />)
    const input = screen.getByRole('searchbox', { name: 'Search Reddit' }) as HTMLInputElement
    fireEvent.input(input, { target: { value: 'keyboards 2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(input.value).toBe('')
  })

  describe('picture at the start', () => {
    const glyph = (container: HTMLElement) => container.querySelector('span[aria-hidden="true"]')!

    it('shows the logo, not the search icon, with no default value', () => {
      const { container } = render(<SearchBox action="/search" />)
      expect(glyph(container).querySelector('img')).not.toBeNull()
      expect(glyph(container).querySelector('svg')).toBeNull()
    })

    it('shows the search icon, not the logo, with a default value', () => {
      const { container } = render(<SearchBox action="/search" defaultValue="cats" />)
      expect(glyph(container).querySelector('svg')).not.toBeNull()
      expect(glyph(container).querySelector('img')).toBeNull()
    })

    it('shows the logo when the list starts open', () => {
      const { container } = render(
        <SearchBox action="/search" defaultOpen defaultValue="cats" suggestions={[]} />,
      )
      expect(glyph(container).querySelector('img')).not.toBeNull()
      expect(glyph(container).querySelector('svg')).toBeNull()
    })

    it('does not swap when the text changes', () => {
      const { container } = render(<SearchBox action="/search" />)
      fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'cats' } })
      expect(glyph(container).querySelector('img')).not.toBeNull()
      expect(glyph(container).querySelector('svg')).toBeNull()
    })

    it('adds nothing to the accessibility tree', () => {
      render(<SearchBox action="/search" />)
      expect(screen.getByRole('searchbox', { name: 'Search Reddit' })).not.toBeNull()
      expect(screen.queryByRole('img')).toBeNull()
      expect(screen.queryByRole('link')).toBeNull()
    })
  })
})
