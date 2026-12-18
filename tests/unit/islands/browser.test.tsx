// @vitest-environment happy-dom
import type { ReactNode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nav = { pathname: '/home', search: '', pending: false }
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}))
vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string
    children: ReactNode
    className?: string
  }) => (
    <a className={className} href={href}>
      {children}
    </a>
  ),
  useLinkStatus: () => ({ pending: nav.pending }),
}))
const addNextjsError = vi.fn()
vi.mock('@datadog/browser-rum-nextjs', () => ({ addNextjsError }))
vi.mock('@/app/actions/settings', () => ({ setTheme: vi.fn(), setBlurNsfw: vi.fn() }))

const { ThemeToggle } = await import('@/components/islands/theme-toggle')
const { PopoverDismiss } = await import('@/components/islands/popover-dismiss')
const { LinkPendingHint } = await import('@/components/islands/link-pending-hint')

let reducedMotion = false
let deviceDark = false
const deviceListeners = new Set<() => void>()
beforeEach(() => {
  reducedMotion = false
  deviceDark = false
  deviceListeners.clear()
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('prefers-color-scheme') ? deviceDark : reducedMotion,
      addEventListener: (_: string, listener: () => void) => deviceListeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => deviceListeners.delete(listener),
    })),
  )
  document.documentElement.dataset.theme = 'system'
  document.cookie = 'rv_theme=; Max-Age=0; Path=/'
})
afterEach(cleanup)

describe('ThemeToggle', () => {
  it('mirrors the device while following it', () => {
    deviceDark = true
    render(<ThemeToggle theme="system" />)
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Matches your device')).toBeTruthy()
    expect(screen.queryByText('Match my device')).toBeNull()
  })

  it('starts from a saved choice, whatever the device says', () => {
    deviceDark = true
    render(<ThemeToggle theme="light" />)
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('Always light')).toBeTruthy()
  })

  it('applies the choice inside a view transition and remembers it', () => {
    const startViewTransition = vi.fn((apply: () => void) => apply())
    Object.assign(document, { startViewTransition })
    render(<ThemeToggle theme="system" />)
    fireEvent.click(screen.getByRole('switch'))
    expect(startViewTransition).toHaveBeenCalledOnce()
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(document.cookie).toContain('rv_theme=dark')
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('Always dark')).toBeTruthy()
  })

  it('skips the crossfade under reduced motion, and can hand control back to the device', () => {
    reducedMotion = true
    const startViewTransition = vi.fn()
    Object.assign(document, { startViewTransition })
    render(<ThemeToggle theme="dark" />)
    fireEvent.click(screen.getByRole('switch'))
    expect(document.documentElement.dataset.theme).toBe('light')
    fireEvent.click(screen.getByText('Match my device'))
    expect(document.documentElement.dataset.theme).toBe('system')
    expect(startViewTransition).not.toHaveBeenCalled()
    expect(screen.queryByText('Match my device')).toBeNull()
  })

  it('follows the device when it changes while set to system', () => {
    render(<ThemeToggle theme="system" />)
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false')
    act(() => {
      deviceDark = true
      for (const listener of deviceListeners) listener()
    })
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
  })
})

describe('PopoverDismiss', () => {
  let open: HTMLElement
  let hidePopover: ReturnType<typeof vi.fn>
  let link: HTMLAnchorElement
  let query: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    nav.pathname = '/home'
    nav.search = ''
    hidePopover = vi.fn()
    open = document.createElement('div')
    open.setAttribute('popover', 'auto')
    Object.assign(open, { hidePopover })
    link = document.createElement('a')
    link.href = '/design?sort=hot'
    open.append(link)
    document.body.append(open)
    query = vi
      .spyOn(document, 'querySelectorAll')
      .mockImplementation(((selector: string) =>
        selector === '[popover="auto"]:popover-open'
          ? [open]
          : []) as unknown as typeof document.querySelectorAll)
  })

  afterEach(() => {
    query.mockRestore()
    open.remove()
  })

  it('closes open auto popovers, not the manual toaster, when the route changes', () => {
    const { rerender } = render(<PopoverDismiss />)
    hidePopover.mockClear()
    nav.pathname = '/r/pics'
    rerender(<PopoverDismiss />)
    expect(hidePopover).toHaveBeenCalledOnce()
  })

  it('leaves them open for a change of the query alone, unless asked to follow it', () => {
    const { rerender } = render(<PopoverDismiss />)
    hidePopover.mockClear()
    nav.search = 'sort=hot'
    rerender(<PopoverDismiss />)
    expect(hidePopover).not.toHaveBeenCalled()
  })

  it('closes them when only the query changes, when asked to follow it', () => {
    const { rerender } = render(<PopoverDismiss queryLinks />)
    hidePopover.mockClear()
    nav.search = 'sort=hot'
    rerender(<PopoverDismiss queryLinks />)
    expect(hidePopover).toHaveBeenCalledOnce()
  })

  it('closes a popover on a plain click on a link inside it, and lets the link navigate', () => {
    render(<PopoverDismiss queryLinks />)
    hidePopover.mockClear()
    const proceeded = fireEvent.click(link)
    expect(hidePopover).toHaveBeenCalledOnce()
    expect(proceeded).toBe(true)
  })

  it.each([
    ['cmd', { metaKey: true }],
    ['ctrl', { ctrlKey: true }],
    ['shift', { shiftKey: true }],
    ['alt', { altKey: true }],
    ['middle', { button: 1 }],
  ])('keeps it open for a %s click', (_name, init) => {
    render(<PopoverDismiss queryLinks />)
    hidePopover.mockClear()
    fireEvent.click(link, init)
    expect(hidePopover).not.toHaveBeenCalled()
  })

  it('keeps it open for a link that opens a new tab, and for a click outside any link', () => {
    render(<PopoverDismiss queryLinks />)
    hidePopover.mockClear()
    link.target = '_blank'
    fireEvent.click(link)
    link.target = ''
    fireEvent.click(open)
    expect(hidePopover).not.toHaveBeenCalled()
  })

  it('ignores link clicks unless asked', () => {
    render(<PopoverDismiss />)
    hidePopover.mockClear()
    fireEvent.click(link)
    expect(hidePopover).not.toHaveBeenCalled()
  })
})

describe('LinkPendingHint', () => {
  it('marks itself while its link is pending', () => {
    nav.pending = false
    const { container, rerender } = render(<LinkPendingHint />)
    expect(container.querySelector('[data-pending]')).toBeNull()
    nav.pending = true
    rerender(<LinkPendingHint />)
    expect(container.querySelector('[data-pending]')).not.toBeNull()
  })
})

describe('error fallbacks', () => {
  it('offers a retry on the route error page', async () => {
    const { default: AppError } = await import('@/app/(app)/error')
    const retry = vi.fn()
    render(<AppError error={new Error('x')} retry={retry} />)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })))
    expect(retry).toHaveBeenCalledOnce()
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/home')
  })

  it('renders its own document, reports the error, and offers a retry when the root layout fails', async () => {
    const { default: GlobalError } = await import('@/app/global-error')
    const retry = vi.fn()
    const error = new Error('x')
    // The page brings its own <html>, which React flags as misplaced inside the test's <div>.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<GlobalError error={error} retry={retry} />)
    expect(document.querySelector('title')?.textContent).toBe(
      'Something went wrong · Reddit Viewer',
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(addNextjsError).toHaveBeenCalledWith(error)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })))
    expect(retry).toHaveBeenCalledOnce()
  })
})
