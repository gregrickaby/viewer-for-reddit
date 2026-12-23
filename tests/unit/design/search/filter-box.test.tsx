import { Activity } from 'react'
// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { FilterBox } from '@/components/design/search/filter-box'

afterEach(cleanup)

const box = (value: string) => (
  <FilterBox
    action="/subreddits"
    clearHref="/subreddits"
    label="Filter"
    placeholder="Filter"
    value={value}
  />
)

const field = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Filter' })

function pointer(coarse: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)' && coarse,
  }))
}

describe('filter box form', () => {
  it('shows an older filter when the address goes back to it', () => {
    const view = render(box('one'))
    fireEvent.input(field(), { target: { value: 'two' } })
    fireEvent.submit(field().form!)
    view.rerender(box('two'))
    expect(field().value).toBe('two')
    fireEvent.input(field(), { target: { value: 'three' } })
    fireEvent.submit(field().form!)
    view.rerender(box('three'))
    field().focus()
    view.rerender(box('two'))
    expect(field().value).toBe('two')
    expect(document.activeElement).toBe(field())
  })

  it('shows the first filter again when the address returns to it', () => {
    const view = render(box('one'))
    view.rerender(box('two'))
    view.rerender(box('one'))
    expect(field().value).toBe('one')
  })

  it('shows the sent filter on a later visit, after another one arrived first', () => {
    const view = render(box('one'))
    fireEvent.input(field(), { target: { value: 'two' } })
    fireEvent.submit(field().form!)
    view.rerender(box('three'))
    view.rerender(box('two'))
    expect(field().value).toBe('two')
  })

  it('sends to this page without an action', () => {
    render(<FilterBox label="Filter" placeholder="Filter" />)
    expect(field().form!.getAttribute('action')).toBe('')
  })

  it('keeps text typed after sending when the sent filter arrives', () => {
    const view = render(box('start'))
    fireEvent.input(field(), { target: { value: ' plants' } })
    fireEvent.submit(field().form!)
    fireEvent.input(field(), { target: { value: ' plants indoors' } })
    view.rerender(box('plants'))
    expect(field().value).toBe(' plants indoors')
  })

  it('empties the field when the filter is cleared, and keeps focus', () => {
    const view = render(box('foo'))
    fireEvent.input(field(), { target: { value: 'foob' } })
    field().focus()
    view.rerender(box(''))
    expect(field().value).toBe('')
    expect(document.activeElement).toBe(field())
  })

  it('keeps text typed before the script loaded', () => {
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = renderToString(box('foo'))
    container.querySelector('input')!.value = 'food'
    render(box('foo'), { container, hydrate: true })
    expect(field().value).toBe('food')
  })

  it('keeps typed text when the page is hidden and shown again', () => {
    const page = (mode: 'hidden' | 'visible') => <Activity mode={mode}>{box('foo')}</Activity>
    const view = render(page('visible'))
    fireEvent.input(field(), { target: { value: 'food' } })
    view.rerender(page('hidden'))
    view.rerender(page('visible'))
    expect(field().value).toBe('food')
  })

  it('blurs the field on a coarse pointer when sent', () => {
    pointer(true)
    render(box(''))
    field().focus()
    fireEvent.submit(field().form!)
    expect(document.activeElement).not.toBe(field())
  })

  it('keeps focus in the field on a fine pointer when sent', () => {
    pointer(false)
    render(box(''))
    field().focus()
    fireEvent.submit(field().form!)
    expect(document.activeElement).toBe(field())
  })
})
