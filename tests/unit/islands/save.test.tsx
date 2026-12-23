// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

type Result = ActionResult<{ saved: boolean }>
const setSaved = vi.fn<(formData: FormData) => Promise<Result>>()
vi.mock('@/app/actions/things', () => ({ vote: vi.fn(), setSaved }))
const toast = vi.fn()
vi.mock('@/lib/browser/toasts', () => ({ toast }))

const { Save } = await import('@/components/islands/save')
const { forgetKept } = await import('@/components/islands/kept')

const failure = {
  ok: false as const,
  error: { code: 'REDDIT' as const, message: 'This thread is locked.' },
}

let settle: (result: Result) => void
beforeEach(() => {
  // These tests share fullnames, and what Reddit confirmed is kept for the life of the tab.
  forgetKept()
  setSaved.mockImplementation(() => new Promise<Result>((resolve) => (settle = resolve)))
  setSaved.mockClear()
  toast.mockClear()
})
// An action nobody answered would hold up every later transition in the file.
afterEach(async () => {
  await act(async () => settle?.({ ok: true, data: { saved: false } }))
  cleanup()
})

const button = () => screen.getByRole('button')

describe('Save', () => {
  it('is a submit button in a form that says what it would set', () => {
    const { container } = render(<Save fullname="t3_abc" saved={false} />)
    expect(container.querySelector('form')).toBeTruthy()
    expect(button().getAttribute('type')).toBe('submit')
    expect(button().hasAttribute('aria-pressed')).toBe(false)
    expect(button().textContent).toBe('Save')
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy()
    expect(container.querySelector<HTMLInputElement>('input[name=saved]')!.value).toBe('true')
  })

  it.each([false, true])('names its click Save for Datadog (saved: %s)', (saved) => {
    render(<Save fullname="t3_abc" saved={saved} />)
    expect(button().getAttribute('data-dd-action-name')).toBe('Save')
  })

  it('saves at once and confirms', async () => {
    render(<Save fullname="t3_abc" saved={false} />)
    await act(async () => fireEvent.click(button()))
    expect(button().textContent).toBe('Saved')
    // The name is the text on screen, and the name alone carries the state.
    expect(screen.getByRole('button', { name: 'Saved' })).toBeTruthy()
    expect(button().hasAttribute('aria-pressed')).toBe(false)
    expect(Object.fromEntries(setSaved.mock.calls[0]![0])).toEqual({ id: 't3_abc', saved: 'true' })
    await act(async () => settle({ ok: true, data: { saved: true } }))
    expect(button().getAttribute('aria-label')).toBe('Saved')
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Saved' })
  })

  it('starts saved and unsaves', async () => {
    render(<Save fullname="t3_abc" saved />)
    expect(button().getAttribute('aria-label')).toBe('Saved')
    expect(button().textContent).toBe('Saved')
    await act(async () => fireEvent.click(button()))
    expect(Object.fromEntries(setSaved.mock.calls[0]![0])).toEqual({ id: 't3_abc', saved: 'false' })
    expect(button().getAttribute('aria-label')).toBe('Save')
    await act(async () => settle({ ok: true, data: { saved: false } }))
    expect(toast).toHaveBeenCalledWith({ tone: 'success', message: 'Removed from saved' })
  })

  it('rolls back and explains when Reddit refuses', async () => {
    render(<Save fullname="t3_abc" saved />)
    await act(async () => fireEvent.click(button()))
    await act(async () => settle(failure))
    expect(button().getAttribute('aria-label')).toBe('Saved')
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: 'This thread is locked.' })
  })

  it('rolls back when the action promise rejects', async () => {
    setSaved.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')))
    render(<Save fullname="t3_abc" saved={false} />)
    await act(async () => fireEvent.click(button()))
    expect(button().getAttribute('aria-label')).toBe('Save')
    expect(toast).toHaveBeenCalledWith({
      tone: 'error',
      message: "Couldn't reach the server. Try again.",
    })
  })

  it('sends the state it shows when pressed twice before the first answer', async () => {
    render(<Save fullname="t3_abc" saved={false} />)
    await act(async () => fireEvent.click(button()))
    await act(async () => fireEvent.click(button()))
    expect(Object.fromEntries(setSaved.mock.calls[1]![0])).toEqual({ id: 't3_abc', saved: 'false' })
    expect(button().getAttribute('aria-label')).toBe('Save')
  })

  it('keeps focus on the button', async () => {
    render(<Save fullname="t3_abc" saved={false} />)
    button().focus()
    await act(async () => fireEvent.click(button()))
    expect(document.activeElement).toBe(button())
  })
})

describe('the forms around the design controls', () => {
  it('have a box of their own, so the card can lift the control above its link', async () => {
    const { readFile } = await import('node:fs/promises')
    const css = await readFile('components/islands/form.module.css', 'utf8')
    expect(css).not.toMatch(/display:\s*contents/)
    expect(css).toMatch(/display:\s*flex/)
  })
})
