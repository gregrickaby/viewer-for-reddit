import type { ComponentProps } from 'react'
// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Button, ButtonLink } from '@/components/design/ui/button'

// Stands in for the router's link, to tell it from a plain `a`.
const routed = vi.hoisted(() => vi.fn())
vi.mock('next/link', () => ({
  default: ({
    transitionTypes,
    ...props
  }: ComponentProps<'a'> & { transitionTypes?: string[] }) => {
    routed({ ...props, transitionTypes })
    const { children, ...rest } = props
    return <a {...rest}>{children}</a>
  },
}))

afterEach(cleanup)

describe('button', () => {
  it('is a plain button that does not submit a form by default', () => {
    render(<Button>Sign in</Button>)
    expect(screen.getByRole('button', { name: 'Sign in' }).getAttribute('type')).toBe('button')
  })

  it('does nothing when disabled', () => {
    const onClick = vi.fn()
    render(
      <Button disabled onClick={onClick} variant="secondary">
        Cancel
      </Button>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClick).not.toHaveBeenCalled()
  })

  it('adds the extra-small look only when asked, so other buttons keep theirs', () => {
    render(
      <>
        <Button>Sign in</Button>
        <Button size="xs" variant="secondary">
          Join
        </Button>
      </>,
    )
    expect(screen.getByRole('button', { name: 'Sign in' }).className).not.toContain('xs')
    expect(screen.getByRole('button', { name: 'Join' }).className).toContain('xs')
  })

  it('adds the small and large looks only when asked, and one at a time', () => {
    render(
      <>
        <Button>Sign in</Button>
        <Button size="sm">Retry</Button>
        <Button size="lg">Try again</Button>
      </>,
    )
    const plain = screen.getByRole('button', { name: 'Sign in' }).className
    const small = screen.getByRole('button', { name: 'Retry' }).className
    const large = screen.getByRole('button', { name: 'Try again' }).className
    expect(plain).not.toMatch(/\b(sm|lg)\b/)
    expect(small).toMatch(/\bsm\b/)
    expect(small).not.toMatch(/\blg\b/)
    expect(large).toMatch(/\blg\b/)
    expect(large).not.toMatch(/\bsm\b/)
  })
})

describe('button link', () => {
  it('is a link that keeps its address, query string included, and wears the button look', () => {
    render(<ButtonLink href="/api/auth/login?returnTo=%2Fr%2FPugLife">Sign in again</ButtonLink>)
    const link = screen.getByRole('link', { name: 'Sign in again' })
    expect(link.getAttribute('href')).toBe('/api/auth/login?returnTo=%2Fr%2FPugLife')
    expect(link.className).toContain('button')
    expect(link.className).toContain('primary')
  })

  it('takes the secondary look when asked', () => {
    render(
      <ButtonLink href="/x" variant="secondary">
        Back
      </ButtonLink>,
    )
    expect(screen.getByRole('link', { name: 'Back' }).className).toContain('secondary')
  })
})

describe('button link, in the app', () => {
  it('is a router link for an app page, and keeps the button look', () => {
    routed.mockClear()
    render(
      <ButtonLink href="/home" transitionTypes={['nav-back']} variant="secondary">
        Home
      </ButtonLink>,
    )
    const link = screen.getByRole('link', { name: 'Home' })
    expect(link.getAttribute('href')).toBe('/home')
    expect(link.className).toContain('secondary')
    expect(routed).toHaveBeenCalledWith(
      expect.objectContaining({ href: '/home', transitionTypes: ['nav-back'] }),
    )
  })

  it('stays a plain link for an outside address, without the transition types', () => {
    routed.mockClear()
    render(
      <ButtonLink href="https://example.com/x" transitionTypes={['nav-back']}>
        Out
      </ButtonLink>,
    )
    expect(screen.getByRole('link', { name: 'Out' }).getAttribute('href')).toBe(
      'https://example.com/x',
    )
    expect(routed).not.toHaveBeenCalled()
  })
})
