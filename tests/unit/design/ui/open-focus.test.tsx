// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { OpenFocus } from '@/components/design/ui/open-focus'

afterEach(cleanup)

function Menu({ current = true }: { current?: boolean }) {
  return (
    <>
      <button popoverTarget="sort" type="button">
        Sort
      </button>
      <button popoverTarget="other" type="button">
        Other
      </button>
      <div id="sort" popover="auto">
        <ul>
          <li>
            <button type="button">Hot</button>
            {current ? <OpenFocus /> : null}
          </li>
        </ul>
      </div>
    </>
  )
}

const panel = () => document.getElementById('sort')!
const row = () => screen.getByText('Hot')

function toggle(newState: 'open' | 'closed') {
  fireEvent(panel(), Object.assign(new Event('beforetoggle'), { newState }))
}

/** `detail` is the click count: a mouse press or tap sends 1, Enter and screen readers 0. */
function open(trigger: string, detail: number) {
  fireEvent.click(screen.getByText(trigger), { detail })
  toggle('open')
}

const ringOff = () => panel().hasAttribute('data-pointer')

describe('the current row of a menu', () => {
  it('is the one the popover focuses', () => {
    render(<Menu />)
    expect(row().hasAttribute('autofocus')).toBe(true)
  })

  it('has no focus ring when the menu is opened by a press, until a key is used', () => {
    render(<Menu />)
    open('Sort', 1)
    expect(ringOff()).toBe(true)
    fireEvent.keyDown(row(), { key: 'ArrowDown' })
    expect(ringOff()).toBe(false)
  })

  it('keeps the ring when the menu is opened from the keyboard', () => {
    render(<Menu />)
    open('Sort', 0)
    expect(ringOff()).toBe(false)
  })

  it('ignores a press on another menu button', () => {
    render(<Menu />)
    open('Other', 1)
    expect(ringOff()).toBe(false)
  })

  it('clears the mark on close, and a later open from script keeps the ring', () => {
    render(<Menu />)
    open('Sort', 1)
    toggle('closed')
    expect(ringOff()).toBe(false)
    toggle('open')
    expect(ringOff()).toBe(false)
  })

  it('gives up focus and the mark when it stops being the current row', () => {
    const { rerender } = render(<Menu />)
    open('Sort', 1)
    rerender(<Menu current={false} />)
    expect(row().hasAttribute('autofocus')).toBe(false)
    expect(ringOff()).toBe(false)
    open('Sort', 1)
    expect(ringOff()).toBe(false)
  })

  it('works on a link outside a popover, and lets go of it when removed', () => {
    const list = (current: boolean) => (
      <ul>
        <li>
          <a href="#top">Top</a>
          {current ? <OpenFocus /> : null}
        </li>
      </ul>
    )
    const { rerender } = render(list(true))
    expect(screen.getByRole('link').hasAttribute('autofocus')).toBe(true)
    rerender(list(false))
    expect(screen.getByRole('link').hasAttribute('autofocus')).toBe(false)
  })

  it('does nothing in a row with no link or button', () => {
    const { container } = render(
      <ul>
        <li>
          Top
          <OpenFocus />
        </li>
      </ul>,
    )
    expect(container.querySelector('[autofocus]')).toBeNull()
  })
})
