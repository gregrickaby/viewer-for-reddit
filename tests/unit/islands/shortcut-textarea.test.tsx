// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { ShortcutTextarea } = await import('@/components/islands/shortcut-textarea')

afterEach(cleanup)

describe('ShortcutTextarea', () => {
  it('submits its form on Cmd or Ctrl+Enter, and ignores a plain Enter', () => {
    render(
      <form>
        <ShortcutTextarea aria-label="Text" name="text" />
      </form>,
    )
    const requestSubmit = vi.fn()
    Object.assign(document.querySelector('form')!, { requestSubmit })
    const box = screen.getByRole('textbox')
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(requestSubmit).not.toHaveBeenCalled()
    fireEvent.keyDown(box, { key: 'Enter', metaKey: true })
    fireEvent.keyDown(box, { key: 'Enter', ctrlKey: true })
    expect(requestSubmit).toHaveBeenCalledTimes(2)
  })
})
