// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import type * as Navigation from 'next/navigation'
import { within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => 'fern_fan') }))
vi.mock('@/lib/settings', () => ({
  getSettings: vi.fn(async () => ({ theme: 'system', blurNsfw: false, feedView: 'card' })),
}))
vi.mock('@/components/shell/my-avatar', () => ({ getMyAvatar: vi.fn(async () => null) }))
vi.mock('@/app/actions/auth', () => ({ signOut: vi.fn() }))
vi.mock('@/app/actions/settings', () => ({ setTheme: vi.fn(), setBlurNsfw: vi.fn() }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof Navigation>()),
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/home',
  useSearchParams: () => new URLSearchParams(),
}))

const { AppHeader } = await import('@/components/shell/app-header')

/** The header's link named for the site. It throws unless there is exactly one. */
const nameLink = () =>
  within(document.querySelector('header')!).getByRole('link', { name: 'Reddit Viewer' })

describe('the name in the signed-in header', () => {
  beforeEach(async () => {
    document.body.innerHTML = await renderServer(<AppHeader />, {
      progressiveChunkSize: Infinity,
    })
  })

  it('is one link home that screen readers call Reddit Viewer', () => {
    expect(nameLink().getAttribute('href')).toBe('/home')
  })

  it('is drawn as an inline picture in the link’s color', () => {
    const pictures = nameLink().querySelectorAll('svg')
    expect(pictures).toHaveLength(1)
    const picture = pictures[0]!
    expect(picture.getAttribute('aria-hidden')).toBe('true')
    const path = picture.querySelector('path')
    expect(path?.getAttribute('d')).toBeTruthy()
    expect([picture.getAttribute('fill'), path?.getAttribute('fill')]).toContain('currentColor')
  })

  it('keeps its words for screen readers only', () => {
    const link = nameLink()
    const words = link.querySelector('.visually-hidden')
    expect(words?.textContent).toBe('Reddit Viewer')
    // Nothing else in the link is text.
    expect(link.textContent).toBe('Reddit Viewer')
  })

  it('is not set in the device font', () => {
    const css = readFileSync('components/design/shell/site-header.module.css', 'utf8')
    expect(css).not.toContain('--font-ui')
  })
})
