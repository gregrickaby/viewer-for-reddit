import { Window } from 'happy-dom'
import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

vi.mock('next/font/google', () => ({
  Reddit_Sans: () => ({ variable: 'font-sans-var' }),
}))
// The landing page asks who is reading, to tell the reader's other tabs.
vi.mock('@/lib/auth/session', () => ({ getUsername: vi.fn(async () => null) }))

const { default: LandingPage } = await import('@/app/(public)/page')

/** Both sign-in forms of the landing page at an address with these search params. */
async function signInForms(search: Record<string, string | string[]>) {
  const html = await renderServer(
    <LandingPage params={Promise.resolve({})} searchParams={Promise.resolve(search)} />,
    // Settled boundaries stay in place, so no fallback form is counted beside its replacement.
    { progressiveChunkSize: Infinity },
  )
  const { document } = new Window()
  document.body.innerHTML = html
  const forms = [...document.querySelectorAll('form[action="/api/auth/login"]')]
  expect(forms).toHaveLength(2)
  return forms
}

/** The `next` each form sends, or null for a form without one. */
async function nextOfEach(search: Record<string, string | string[]>) {
  const forms = await signInForms(search)
  return forms.map(
    (form) =>
      form.querySelector('input[type="hidden"][name="next"]')?.getAttribute('value') ?? null,
  )
}

describe('signing in from a shared link', () => {
  it('carries `next` in both sign-in forms', async () => {
    expect(await nextOfEach({ next: '/r/pics?sort=top' })).toEqual([
      '/r/pics?sort=top',
      '/r/pics?sort=top',
    ])
  })

  it('sends no `next` from either form when the address has none', async () => {
    expect(await nextOfEach({})).toEqual([null, null])
  })

  it('carries an off-site `next` in neither form', async () => {
    const forms = await signInForms({ next: 'https://example.com' })
    const values = forms.flatMap((form) =>
      [...form.querySelectorAll('input')].map((input) => input.getAttribute('value') ?? ''),
    )
    expect(values.filter((value) => value.includes('example.com'))).toEqual([])
  })

  it('sends no `next` from either form when the address has two', async () => {
    expect(await nextOfEach({ next: ['/r/pics', '/r/aww'] })).toEqual([null, null])
  })
})
