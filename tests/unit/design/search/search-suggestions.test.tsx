// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const linkProps: Record<string, unknown>[] = []

vi.mock('next/link', () => ({
  default: ({ children, prefetch, ...props }: Record<string, unknown>) => {
    linkProps.push({ ...props, prefetch })
    return <a {...props}>{children as never}</a>
  },
}))

import { SearchBox } from '@/components/design/search/search-box'
import type { SearchSuggestion } from '@/components/design/search/search-suggestions'

const COMMUNITIES = [
  { href: '/r/PlantClinic', name: 'PlantClinic', detail: '105K members' },
  { href: '/r/houseplants', name: 'houseplants', nsfw: true },
  { href: '/r/succulents', name: 'succulents', quarantined: true },
] satisfies [SearchSuggestion, SearchSuggestion, SearchSuggestion]

beforeEach(() => {
  linkProps.length = 0
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(cleanup)

function field() {
  return screen.getByRole('combobox') as HTMLInputElement
}

function option(index: number) {
  return screen.getAllByRole('option')[index]!
}

function type(text: string) {
  fireEvent.input(field(), { target: { value: text } })
}

function key(name: string, init: KeyboardEventInit = {}) {
  return fireEvent.keyDown(field(), { key: name, ...init })
}

describe('search box suggestions', () => {
  it('has no list and no combobox without suggestions', () => {
    const { container } = render(<SearchBox action="/search" defaultValue="plant" />)
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'plants' } })
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByRole('searchbox')).toBeTruthy()
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(container.querySelector('[role="status"]')).toBeNull()
  })

  it('is a closed combobox until text is typed, with an empty list and no mark', () => {
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    const input = field()
    expect(input.getAttribute('aria-autocomplete')).toBe('list')
    expect(input.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('listbox')).toBeNull()
    type('plant')
    expect(input.getAttribute('aria-expanded')).toBe('true')
    const list = screen.getByRole('listbox', { name: 'Search suggestions' })
    expect(input.getAttribute('aria-controls')).toBe(list.id)
    expect(input.getAttribute('aria-activedescendant')).toBeNull()
    expect(screen.getAllByRole('option')).toHaveLength(4)
  })

  it('starts open with defaultOpen and a default value', () => {
    render(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={COMMUNITIES} />,
    )
    expect(screen.getByRole('listbox')).toBeTruthy()
  })

  it('makes each row the link, with prefetch off and no link inside an option', () => {
    render(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={COMMUNITIES} />,
    )
    const options = screen.getAllByRole('option')
    for (const option of options) {
      expect(option.tagName).toBe('A')
      expect(option.getAttribute('tabindex')).toBe('-1')
      expect(option.querySelector('a, button')).toBeNull()
    }
    expect(options[1]!.getAttribute('href')).toBe('/r/PlantClinic')
    expect(linkProps.length).toBeGreaterThanOrEqual(4)
    expect(linkProps.every((props) => props.prefetch === false)).toBe(true)
  })

  it('builds the Search for address from the action, the text and the hidden fields', () => {
    render(
      <SearchBox action="/search" defaultOpen defaultValue="" suggestions={[]}>
        <input name="type" type="hidden" value="sr" />
        <input name="sort" type="hidden" value="top & new" />
      </SearchBox>,
    )
    type('c++ & "q" ü')
    const row = option(0)
    expect(row.textContent).toBe('Search for "c++ & "q" ü"')
    expect(row.getAttribute('href')).toBe(
      '/search?q=c%2B%2B+%26+%22q%22+%C3%BC&type=sr&sort=top+%26+new',
    )
  })

  it('submits the form on a plain click of Search for, and leaves a modified click alone', () => {
    render(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={COMMUNITIES} />,
    )
    const requestSubmit = vi.fn()
    HTMLFormElement.prototype.requestSubmit = requestSubmit
    const row = option(0)
    expect(fireEvent.click(row, { ctrlKey: true })).toBe(true)
    expect(requestSubmit).not.toHaveBeenCalled()
    expect(fireEvent.click(row)).toBe(false)
    expect(requestSubmit).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('marks rows with the arrow keys, wrapping through nothing marked', () => {
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    type('plant')
    const input = field()
    const ids = screen.getAllByRole('option').map((option) => option.id)
    const marked = () => input.getAttribute('aria-activedescendant')
    key('ArrowDown')
    expect(marked()).toBe(ids[0])
    key('ArrowDown')
    key('ArrowDown')
    key('ArrowDown')
    expect(marked()).toBe(ids[3])
    key('ArrowDown')
    expect(marked()).toBeNull()
    key('ArrowUp')
    expect(marked()).toBe(ids[3])
    expect(option(3).getAttribute('aria-selected')).toBe('true')
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
  })

  it('opens on an arrow key when closed and leaves Home and End alone', () => {
    render(<SearchBox action="/search" defaultValue="plant" suggestions={COMMUNITIES} />)
    expect(key('Home')).toBe(true)
    expect(key('End')).toBe(true)
    expect(key('ArrowDown')).toBe(false)
    expect(screen.getByRole('listbox')).toBeTruthy()
  })

  it('does not open an empty field with an arrow key', () => {
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    key('ArrowDown')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('opens the marked row on Enter by clicking its link, and submits otherwise', () => {
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    type('plant')
    const onClick = vi.fn((event: Event) => event.preventDefault())
    option(1).addEventListener('click', onClick)
    expect(key('Enter')).toBe(true)
    expect(onClick).not.toHaveBeenCalled()
    key('ArrowDown')
    key('ArrowDown')
    expect(key('Enter')).toBe(false)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('ignores keys while an IME is composing', () => {
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    type('plant')
    key('ArrowDown')
    const before = field().getAttribute('aria-activedescendant')
    expect(key('Enter', { isComposing: true })).toBe(true)
    key('ArrowDown', { isComposing: true })
    key('Escape', { isComposing: true })
    expect(field().getAttribute('aria-activedescendant')).toBe(before)
    expect(screen.getByRole('listbox')).toBeTruthy()
    expect(field().value).toBe('plant')
  })

  it('closes on Escape keeping the text, then clears it with one onQueryChange', () => {
    const onQueryChange = vi.fn()
    render(<SearchBox action="/search" onQueryChange={onQueryChange} suggestions={COMMUNITIES} />)
    type('plant')
    onQueryChange.mockClear()
    expect(key('Escape')).toBe(false)
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(field().value).toBe('plant')
    expect(onQueryChange).not.toHaveBeenCalled()
    expect(key('Escape')).toBe(false)
    expect(field().value).toBe('')
    expect(onQueryChange).toHaveBeenCalledTimes(1)
    expect(onQueryChange).toHaveBeenCalledWith('')
  })

  it('clears the mark on every way of closing, so Enter searches after reopening', () => {
    const closers: Record<string, () => void> = {
      Tab: () => key('Tab'),
      'blur out': () => fireEvent.blur(field(), { relatedTarget: document.body }),
      'press outside': () => fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' })),
      submit: () => fireEvent.submit(field().form!),
      'choosing a row': () => {
        const row = option(1)
        row.addEventListener('click', (event) => event.preventDefault())
        fireEvent.click(row)
      },
      Escape: () => key('Escape'),
    }
    for (const [way, close] of Object.entries(closers)) {
      cleanup()
      render(
        <div>
          <button type="button">Outside</button>
          <SearchBox action="/search" suggestions={COMMUNITIES} />
        </div>,
      )
      type('plant')
      key('ArrowDown')
      key('ArrowDown')
      expect(field().getAttribute('aria-activedescendant'), way).not.toBeNull()
      close()
      expect(screen.queryByRole('listbox'), way).toBeNull()
      fireEvent.click(field())
      expect(screen.getByRole('listbox'), way).toBeTruthy()
      expect(field().getAttribute('aria-activedescendant'), way).toBeNull()
      expect(key('Enter'), way).toBe(true)
    }
  })

  it('clears the mark when Clear is pressed', () => {
    render(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={COMMUNITIES} />,
    )
    key('ArrowDown')
    expect(field().getAttribute('aria-activedescendant')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(field().getAttribute('aria-expanded')).toBe('false')
    field().value = 'plant'
    fireEvent.click(field())
    expect(screen.getByRole('listbox')).toBeTruthy()
    expect(field().getAttribute('aria-activedescendant')).toBeNull()
  })

  it('keeps the list open when focus moves to Clear inside the box', () => {
    render(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={COMMUNITIES} />,
    )
    fireEvent.blur(field(), { relatedTarget: screen.getByRole('button', { name: 'Clear search' }) })
    expect(screen.getByRole('listbox')).toBeTruthy()
  })

  it('keeps the list open on a modified click of a community row', () => {
    render(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={COMMUNITIES} />,
    )
    for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }]) {
      fireEvent.click(option(1), init)
      expect(screen.getByRole('listbox')).toBeTruthy()
    }
    fireEvent.click(option(1))
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('keeps focus in the field when a row is pressed', () => {
    render(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={COMMUNITIES} />,
    )
    expect(fireEvent.mouseDown(option(1))).toBe(false)
  })

  it('says how many communities, only while open and only when the count changes', () => {
    const { rerender } = render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    type('plant')
    expect(status.textContent).toBe('3 communities')
    rerender(<SearchBox action="/search" suggestions={COMMUNITIES.slice(0, 1)} />)
    expect(status.textContent).toBe('1 community')
    rerender(<SearchBox action="/search" suggestions={[]} />)
    expect(status.textContent).toBe('No communities')
    key('Escape')
    expect(status.textContent).toBe('')
  })

  it('keeps the last list while the page waits, and a marked community through new suggestions', () => {
    const { rerender } = render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    type('plant')
    key('ArrowDown')
    key('ArrowDown')
    const marked = option(1)
    expect(field().getAttribute('aria-activedescendant')).toBe(marked.id)
    rerender(<SearchBox action="/search" suggestions={[COMMUNITIES[2], COMMUNITIES[0]]} />)
    const now = screen.getAllByRole('option')
    expect(now[2]!.getAttribute('aria-selected')).toBe('true')
    expect(field().value).toBe('plant')
    rerender(<SearchBox action="/search" suggestions={[COMMUNITIES[1]]} />)
    expect(field().getAttribute('aria-activedescendant')).toBeNull()
  })

  it('unmarks the Search for row when new suggestions arrive, and typing unmarks any row', () => {
    const { rerender } = render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    type('plant')
    key('ArrowDown')
    expect(field().getAttribute('aria-activedescendant')).not.toBeNull()
    rerender(<SearchBox action="/search" suggestions={COMMUNITIES.slice(0, 2)} />)
    expect(field().getAttribute('aria-activedescendant')).toBeNull()
    key('ArrowDown')
    key('ArrowDown')
    type('plants')
    expect(field().getAttribute('aria-activedescendant')).toBeNull()
  })

  it('writes the marks into the row name', () => {
    render(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={COMMUNITIES} />,
    )
    expect(screen.getByRole('option', { name: 'r/houseplants NSFW' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'r/succulents Quarantined' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'r/PlantClinic 105K members' })).toBeTruthy()
  })

  it('counts act-wrapped updates without warnings', () => {
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    act(() => type('plant'))
    expect(screen.getByRole('status').textContent).toBe('3 communities')
  })

  it('leaves Escape alone when there is nothing to close or clear', () => {
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    expect(key('Escape')).toBe(true)
  })

  it("ignores Enter and Escape on keyCode 229, Safari's last composing keydown", () => {
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    type('plant')
    key('ArrowDown')
    const before = field().getAttribute('aria-activedescendant')
    expect(key('Enter', { keyCode: 229 })).toBe(true)
    expect(key('Escape', { keyCode: 229 })).toBe(true)
    expect(screen.getByRole('listbox')).toBeTruthy()
    expect(field().getAttribute('aria-activedescendant')).toBe(before)
    expect(field().value).toBe('plant')
  })

  it('submits the form on Enter with the Search for row marked', () => {
    const requestSubmit = vi.fn()
    HTMLFormElement.prototype.requestSubmit = requestSubmit
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    type('plant')
    key('ArrowDown')
    expect(key('Enter')).toBe(false)
    expect(requestSubmit).toHaveBeenCalledTimes(1)
  })

  it('opens on ArrowUp from closed', () => {
    render(<SearchBox action="/search" defaultValue="plant" suggestions={COMMUNITIES} />)
    expect(key('ArrowUp')).toBe(false)
    expect(screen.getByRole('listbox')).toBeTruthy()
  })

  it('says nothing before an answer, and No communities once the answer is empty', () => {
    const { rerender } = render(<SearchBox action="/search" suggestions={null} />)
    type('plant')
    expect(field().getAttribute('role')).toBe('combobox')
    expect(screen.getAllByRole('option')).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toBe('')
    rerender(<SearchBox action="/search" suggestions={[]} />)
    expect(screen.getByRole('status').textContent).toBe('No communities')
  })

  it('reads typed text from the field, not from its own copy', () => {
    render(<SearchBox action="/search" suggestions={COMMUNITIES} />)
    field().value = 'restored'
    fireEvent.click(field())
    expect(option(0).textContent).toBe('Search for "restored"')
    field().value = 'again'
    key('ArrowDown')
    expect(option(0).textContent).toBe('Search for "again"')
  })

  it('after a form reset reads the new text, closes the list and reports it', async () => {
    const onQueryChange = vi.fn()
    render(
      <SearchBox
        action="/search"
        defaultValue="start"
        onQueryChange={onQueryChange}
        suggestions={COMMUNITIES}
      />,
    )
    type('changed')
    key('ArrowDown')
    onQueryChange.mockClear()
    fireEvent.reset(field().form!)
    field().value = 'start'
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve))
    })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(onQueryChange).toHaveBeenCalledTimes(1)
    expect(onQueryChange).toHaveBeenCalledWith('start')
    fireEvent.click(field())
    expect(option(0).textContent).toBe('Search for "start"')
    expect(field().getAttribute('aria-activedescendant')).toBeNull()
  })

  it('makes no onQueryChange call when a reset leaves the text as it was', async () => {
    const onQueryChange = vi.fn()
    render(<SearchBox action="/search" onQueryChange={onQueryChange} suggestions={COMMUNITIES} />)
    fireEvent.reset(field().form!)
    await new Promise((resolve) => setTimeout(resolve))
    expect(onQueryChange).not.toHaveBeenCalled()
  })

  it('reports once for two quick resets that changed the text', async () => {
    const onQueryChange = vi.fn()
    render(
      <SearchBox
        action="/search"
        defaultValue="start"
        onQueryChange={onQueryChange}
        suggestions={COMMUNITIES}
      />,
    )
    type('changed')
    onQueryChange.mockClear()
    fireEvent.reset(field().form!)
    field().value = 'start'
    fireEvent.reset(field().form!)
    await new Promise((resolve) => setTimeout(resolve))
    expect(onQueryChange).toHaveBeenCalledTimes(1)
    expect(onQueryChange).toHaveBeenCalledWith('start')
  })

  it('does nothing after a reset if the box is gone', async () => {
    const onQueryChange = vi.fn()
    const { unmount } = render(
      <SearchBox action="/search" onQueryChange={onQueryChange} suggestions={COMMUNITIES} />,
    )
    fireEvent.reset(field().form!)
    unmount()
    await new Promise((resolve) => setTimeout(resolve))
    expect(onQueryChange).not.toHaveBeenCalled()
  })

  it('updates the Search for address when the page changes a hidden field or the name', () => {
    const { rerender } = render(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={[]}>
        <input name="type" type="hidden" value="sr" />
      </SearchBox>,
    )
    expect(option(0).getAttribute('href')).toBe('/search?q=plant&type=sr')
    rerender(
      <SearchBox action="/search" defaultOpen defaultValue="plant" suggestions={[]}>
        <input name="type" type="hidden" value="link" />
      </SearchBox>,
    )
    expect(option(0).getAttribute('href')).toBe('/search?q=plant&type=link')
    rerender(
      <SearchBox action="/search" defaultOpen defaultValue="plant" name="term" suggestions={[]}>
        <input name="type" type="hidden" value="link" />
      </SearchBox>,
    )
    expect(option(0).getAttribute('href')).toBe('/search?term=plant&type=link')
  })

  it('builds the Search for address from the form: nested and disabled fields, and the action query and keeping its fragment', () => {
    function Fields() {
      return <input name="type" type="hidden" value="sr" />
    }
    render(
      <SearchBox action="/search?old=1#top" defaultOpen defaultValue="a b" suggestions={[]}>
        <Fields />
        <input disabled name="off" type="hidden" value="x" />
      </SearchBox>,
    )
    expect(option(0).getAttribute('href')).toBe('/search?q=a+b&type=sr#top')
  })
})
