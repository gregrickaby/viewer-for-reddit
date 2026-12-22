// @vitest-environment happy-dom
import { Activity } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionResult } from '@/lib/actions/result'

const setBlurNsfw = vi.fn<(data: FormData) => Promise<ActionResult<{ blur: boolean }>>>()
const toast = vi.fn()
vi.mock('@/app/actions/settings', () => ({ setBlurNsfw, setTheme: vi.fn() }))
vi.mock('@/lib/browser/toasts', () => ({ toast }))
vi.mock('next/navigation', () => ({ unstable_rethrow: vi.fn() }))

const { SettingSwitch } = await import('@/components/islands/setting-switch')
const { ThemeSetting } = await import('@/components/islands/theme-setting')

beforeEach(() => {
  setBlurNsfw.mockReset()
  toast.mockClear()
  document.documentElement.dataset.theme = 'system'
  document.cookie = 'rv_theme=; Max-Age=0; Path=/'
  Object.assign(document, { startViewTransition: undefined })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('SettingSwitch', () => {
  it('shows the failed save and puts the switch back', async () => {
    setBlurNsfw.mockResolvedValue({
      ok: false,
      error: { code: 'UNAVAILABLE', message: "Couldn't save that. Try again." },
    })
    render(<SettingSwitch checked={false} label="Blur" />)
    await act(async () => fireEvent.click(screen.getByRole('switch')))
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false')
    expect(toast).toHaveBeenCalledWith({ tone: 'error', message: "Couldn't save that. Try again." })
  })

  it('shows a dropped connection the same way', async () => {
    setBlurNsfw.mockRejectedValue(new Error('offline'))
    render(<SettingSwitch checked label="Blur" />)
    await act(async () => fireEvent.click(screen.getByRole('switch')))
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
    expect(toast).toHaveBeenCalledWith({
      tone: 'error',
      message: "Couldn't reach the server. Try again.",
    })
  })
})

describe('ThemeSetting', () => {
  it('checks the saved mode', () => {
    render(<ThemeSetting theme="dark" />)
    expect((screen.getByRole('radio', { name: 'Dark' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('radio', { name: 'Light' }) as HTMLInputElement).checked).toBe(false)
  })

  it("posts each mode as a form before the app's scripts run", async () => {
    const { renderToString } = await import('react-dom/server')
    const root = document.createElement('div')
    root.innerHTML = renderToString(<ThemeSetting theme="dark" />)
    const buttons = [...root.querySelectorAll('button')]
    // The first is the form's default, which Enter on a radio presses: it names no mode.
    expect(buttons.map((button) => [button.type, button.name, button.value])).toEqual([
      ['submit', '', ''],
      ['submit', 'pick', 'system'],
      ['submit', 'pick', 'light'],
      ['submit', 'pick', 'dark'],
    ])
    expect(root.querySelector('form')!.getAttribute('action')).toBeTruthy()
  })

  it('leaves only the radios once the scripts run', () => {
    render(<ThemeSetting theme="dark" />)
    expect(document.querySelectorAll('button')).toHaveLength(0)
  })

  it('applies a pick at once and remembers it', () => {
    render(<ThemeSetting theme="system" />)
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.cookie).toContain('rv_theme=dark')
    fireEvent.click(screen.getByRole('radio', { name: 'Match my device' }))
    expect(document.documentElement.dataset.theme).toBe('system')
  })

  it('crossfades inside a view transition unless motion is reduced', () => {
    const startViewTransition = vi.fn((apply: () => void) => apply())
    Object.assign(document, { startViewTransition })
    render(<ThemeSetting theme="system" />)
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }))
    expect(startViewTransition).toHaveBeenCalledOnce()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(startViewTransition).toHaveBeenCalledOnce()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('checks the same mode in every copy on the page, without moving focus', () => {
    render(
      <>
        <ThemeSetting theme="system" />
        <ThemeSetting theme="system" />
      </>,
    )
    const [first, second] = screen.getAllByRole('radio', { name: 'Dark' }) as HTMLInputElement[]
    first!.focus()
    fireEvent.click(first!)
    expect(second!.checked).toBe(true)
    expect(document.activeElement).toBe(first)
    const systems = screen.getAllByRole('radio', { name: 'Match my device' }) as HTMLInputElement[]
    fireEvent.click(systems[1]!)
    expect(systems[0]!.checked).toBe(true)
    expect(first!.checked).toBe(false)
  })
})

describe('a setting changed in its other copy', () => {
  it('shows the value the server now reports', () => {
    const { rerender } = render(<SettingSwitch checked={false} label="Blur" />)
    const button = screen.getByRole('switch')
    rerender(<SettingSwitch checked label="Blur" />)
    expect(screen.getByRole('switch')).toBe(button)
    expect(button.getAttribute('aria-checked')).toBe('true')
    expect((button as HTMLButtonElement).value).toBe('off')
  })

  it('checks the mode in use when a hidden page is shown again', () => {
    const page = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <ThemeSetting theme="dark" />
      </Activity>
    )
    document.documentElement.dataset.theme = 'dark'
    const { rerender } = render(page('visible'))
    rerender(page('hidden'))
    document.documentElement.dataset.theme = 'light'
    rerender(page('visible'))
    expect((screen.getByRole('radio', { name: 'Light' }) as HTMLInputElement).checked).toBe(true)
  })

  it('draws no Save button', async () => {
    const { renderToString } = await import('react-dom/server')
    expect(renderToString(<ThemeSetting theme="dark" />)).not.toContain('Save')
  })
})
