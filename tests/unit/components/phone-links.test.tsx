import { describe, expect, it, vi } from 'vitest'

import { renderServer } from '@/tests/helpers/render-server'

// Marks what goes through the client router, so a plain anchor is the one without the mark.
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a data-router="" href={href} {...rest}>
      {children}
    </a>
  ),
}))

const { PhoneLinks } = await import('@/components/shell/phone-links')
const { SidebarMore } = await import('@/components/shell/sidebar-more')

const anchor = (html: string, href: string) =>
  html.match(new RegExp(`<a [^>]*href="${href.replace(/[./]/g, '\\$&')}"[^>]*>`))![0]

describe('the links a phone has no sidebar for', () => {
  it('is its own labelled nav with Popular, All and the sidebar foot links', async () => {
    const out = await renderServer(<PhoneLinks />)
    expect(out.match(/<nav /g)).toHaveLength(1)
    expect(out).toContain('aria-label="More pages"')
    expect(out).not.toContain(' id=')
    for (const label of [
      'Popular',
      'All',
      'Active threads',
      'Custom feeds',
      'About',
      'Donate',
      'GitHub',
    ]) {
      expect(out).toContain(`>${label}</span>`)
    }
  })

  it('loads About and Donate in full, as plain anchors, here and in the sidebar', async () => {
    for (const out of [await renderServer(<PhoneLinks />), await renderServer(<SidebarMore />)]) {
      for (const href of ['/about', '/donate']) {
        expect(anchor(out, href)).not.toContain('data-router')
      }
      expect(anchor(out, '/active')).toContain('data-router')
    }
  })

  it('is the same list in the sidebar, as a plain list with no nav of its own', async () => {
    const out = await renderServer(<SidebarMore />)
    expect(out).not.toContain('<nav')
    expect(out.match(/<li/g)).toHaveLength(5)
    expect(out).toContain('target="_blank"')
  })
})
