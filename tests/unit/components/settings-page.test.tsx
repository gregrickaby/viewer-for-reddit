import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as Settings from '@/lib/settings'
import type { Theme } from '@/lib/theme-cookie'
import { renderServer } from '@/tests/helpers/render-server'

const state = {
  settings: { theme: 'system' as Theme, blurNsfw: false, feedView: 'card' as const },
}
vi.mock('@/lib/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof Settings>()),
  getSettings: vi.fn(async () => state.settings),
}))
vi.mock('@/app/actions/settings', () => ({ setBlurNsfw: vi.fn(), setTheme: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: vi.fn(),
  notFound: vi.fn(),
  usePathname: () => '/settings',
}))

const page = await import('@/app/(app)/settings/page')

beforeEach(() => {
  state.settings = { theme: 'system', blurNsfw: false, feedView: 'card' }
})

describe('settings page', () => {
  it('has a title, links back home and names its groups', async () => {
    const out = await renderServer(page.default())
    expect(out).toContain('Settings</h1>')
    expect(page.metadata.title).toBe('Settings')
    expect(out).toContain('href="/home"')
    expect(out).toContain('>Content</h2>')
    expect(out).toContain('>Experience</h2>')
  })

  it('shows the display mode and the blur setting', async () => {
    const out = await renderServer(page.default())
    expect(out).toContain('Display mode')
    expect(out).toContain('Match my device')
    expect(out).toContain('>Light<')
    expect(out).toContain('>Dark<')
    expect(out).toContain('Blur NSFW media')
    expect(out).toContain('role="switch"')
  })

  it.each(['system', 'light', 'dark'] as const)(
    'checks the saved display mode %s',
    async (theme) => {
      state.settings.theme = theme
      const out = await renderServer(page.default())
      const radios = [...out.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((match) => match[0])
      expect(radios).toHaveLength(3)
      const checked = radios.filter((radio) => radio.includes('checked=""'))
      expect(checked).toHaveLength(1)
      expect(checked[0]).toContain(`value="${theme}"`)
    },
  )

  it('reflects the saved blur setting and offers the opposite one to post', async () => {
    let out = await renderServer(page.default())
    expect(out).toMatch(/aria-checked="false"[^>]*value="on" name="blur"/)
    state.settings.blurNsfw = true
    out = await renderServer(page.default())
    expect(out).toMatch(/aria-checked="true"[^>]*value="off" name="blur"/)
  })

  it('draws no Save button, since the theme cannot be picked without JavaScript', async () => {
    const out = await renderServer(page.default())
    expect(out).not.toContain('<noscript>')
  })
})
